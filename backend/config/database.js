const mongoose = require('mongoose');

const DEFAULT_LOCAL_URI = 'mongodb://127.0.0.1:27017/hub_learning';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let connectionPromise = null;
let listenersAttached = false;
let isShuttingDown = false;
let hasConnectedOnce = false;

/**
 * Mask credentials in a MongoDB connection URI before logging.
 * @param {string} uri
 * @returns {string}
 */
const maskMongoUri = (uri) => {
  if (!uri || typeof uri !== 'string') return '(unset)';
  return uri.replace(/(mongodb(?:\+srv)?:\/\/)([^/@]+@)/i, '$1***@');
};

/**
 * Pause execution for a bounded retry delay, aborting early if shutting down.
 * @param {number} ms
 * @returns {Promise<void>}
 */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Determine whether a MongoDB connection error is transient and worth retrying.
 * @param {Error} err
 * @returns {boolean}
 */
const isRetryableConnectionError = (err) => {
  const message = (err?.message || '').toLowerCase();
  const name = (err?.name || '').toLowerCase();

  if (
    name.includes('mongoparseerror') ||
    message.includes('invalid scheme') ||
    message.includes('authentication failed') ||
    message.includes('auth failed')
  ) {
    return false;
  }
  return true;
};

/**
 * Print actionable diagnostics for MongoDB connection failures.
 * @param {Error} err
 * @param {string} maskedUri
 */
const logConnectionTroubleshooting = (err, maskedUri) => {
  const msg = err?.message || 'Unknown error';
  console.error('\n[Database] ====================================================');
  console.error(`[Database] Failed to connect to MongoDB: ${maskedUri}`);
  console.error(`[Database] Error: ${msg}`);

  if (msg.includes('ECONNREFUSED')) {
    console.error('[Database] Cause: No MongoDB server is accepting connections at the configured host/port.');
    console.error('[Database] Arch Linux Quick Fix:');
    console.error('  - Docker (recommended): npm run db:up  (or: docker compose up -d mongodb)');
    console.error('  - Native AUR mongod:    yay -S mongodb-bin && sudo systemctl enable --now mongodb');
    console.error('  - Verify .env contains: MONGODB_URI=mongodb://127.0.0.1:27017/hub_learning');
  } else if (msg.includes('ENOTFOUND')) {
    console.error('[Database] Cause: MongoDB hostname could not be resolved. Check MONGODB_URI and DNS/network.');
  } else if (/authentication failed|auth failed/i.test(msg)) {
    console.error('[Database] Cause: Invalid MongoDB username/password or authSource in MONGODB_URI.');
  } else if (/timed out|serverselection/i.test(msg)) {
    console.error('[Database] Cause: Connection timed out waiting for MongoDB server selection.');
    console.error('[Database] Verify MongoDB is running, port 27017 is reachable, or Atlas IP allowlist is configured.');
  }
  console.error('[Database] ====================================================\n');
};

/**
 * Register Mongoose connection lifecycle event listeners once.
 */
const attachConnectionListeners = () => {
  if (listenersAttached) return;
  listenersAttached = true;

  const conn = mongoose.connection;

  conn.on('connected', () => {
    hasConnectedOnce = true;
    console.log(
      `[Database] Connection active (db: "${conn.name}", host: ${conn.host}:${conn.port || 27017}).`
    );
  });

  conn.on('reconnected', () => {
    hasConnectedOnce = true;
    console.log('[Database] MongoDB reconnected successfully.');
  });

  conn.on('disconnected', () => {
    if (isShuttingDown) {
      console.log('[Database] MongoDB disconnected cleanly for shutdown.');
    } else if (hasConnectedOnce) {
      console.warn('[Database] MongoDB connection lost unexpectedly. Driver will attempt recovery.');
    }
  });

  conn.on('error', (err) => {
    if (hasConnectedOnce) {
      console.error('[Database] Mongoose connection error:', err.message);
    }
  });
};

/**
 * Parse positive integer environment variables safely with fallback.
 * @param {string|undefined} raw
 * @param {number} fallback
 * @returns {number}
 */
const parsePositiveInt = (raw, fallback) => {
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

/**
 * Connect to persistent MongoDB storage with bounded retries and timeout handling.
 * Prevents duplicate connections when called multiple times concurrently.
 * @returns {Promise<mongoose.Connection>}
 */
const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (connectionPromise) {
    return connectionPromise;
  }

  isShuttingDown = false;
  attachConnectionListeners();

  const rawUri = (process.env.MONGODB_URI || '').trim();
  if (!rawUri) {
    console.warn(
      `[Database] MONGODB_URI is not set in environment; defaulting to ${DEFAULT_LOCAL_URI}`
    );
  }
  const uri = rawUri || DEFAULT_LOCAL_URI;
  const maskedUri = maskMongoUri(uri);

  if (!/^mongodb(\+srv)?:\/\//i.test(uri)) {
    throw new Error(
      `Invalid MONGODB_URI "${maskedUri}". URI must start with "mongodb://" or "mongodb+srv://".`
    );
  }

  const isProduction = process.env.NODE_ENV === 'production' || process.env.RENDER === 'true';
  const maxRetries = parsePositiveInt(process.env.MONGODB_MAX_RETRIES, 5);
  const baseDelayMs = parsePositiveInt(process.env.MONGODB_RETRY_DELAY_MS, 2000);
  const serverSelectionTimeoutMS = parsePositiveInt(
    process.env.MONGODB_SERVER_SELECTION_TIMEOUT_MS,
    isProduction ? 30000 : 5000
  );

  const connectOptions = {
    serverSelectionTimeoutMS,
    connectTimeoutMS: isProduction ? 30000 : 10000,
    socketTimeoutMS: 45000,
    maxPoolSize: 10,
    minPoolSize: 1,
    ...( /^mongodb\+srv:/i.test(uri) ? {} : { family: 4 } ),
  };

  connectionPromise = (async () => {
    let lastError = null;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      if (isShuttingDown) {
        throw new Error('Database connection aborted because server is shutting down.');
      }

      try {
        console.log(
          `[Database] Connecting to MongoDB (${maskedUri}) [attempt ${attempt}/${maxRetries}]...`
        );
        await mongoose.connect(uri, connectOptions);
        console.log('[Database] MongoDB connected successfully.');
        console.log('[Database] Database initialization completed.');
        return mongoose.connection;
      } catch (err) {
        lastError = err;
        console.warn(
          `[Database] Connection attempt ${attempt}/${maxRetries} failed: ${err.message}`
        );

        if (!isRetryableConnectionError(err) || attempt === maxRetries) {
          break;
        }

        const backoffMs = Math.min(baseDelayMs * Math.pow(2, attempt - 1), 10000);
        console.log(`[Database] Retrying MongoDB connection in ${backoffMs}ms...`);
        await sleep(backoffMs);
      }
    }

    logConnectionTroubleshooting(lastError, maskedUri);
    throw lastError;
  })();

  try {
    return await connectionPromise;
  } finally {
    connectionPromise = null;
  }
};

/**
 * Gracefully close the active MongoDB connection.
 * @returns {Promise<void>}
 */
const disconnectDB = async () => {
  isShuttingDown = true;

  try {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close(false);
      console.log('[Database] MongoDB connection closed gracefully.');
    }
  } catch (error) {
    console.error('[Database] Error during disconnect:', error.message);
    throw error;
  } finally {
    hasConnectedOnce = false;
    connectionPromise = null;
  }
};

/**
 * Return current MongoDB connection health metadata.
 * @returns {{ connected: boolean, readyState: number, state: string, host: string|null, port: number|null, database: string|null }}
 */
const getDBStatus = () => {
  const conn = mongoose.connection;
  return {
    connected: conn.readyState === 1,
    readyState: conn.readyState,
    state: READY_STATE_LABELS[conn.readyState] || 'unknown',
    host: conn.host || null,
    port: conn.port || null,
    database: conn.name || null,
  };
};

module.exports = {
  connectDB,
  disconnectDB,
  getDBStatus,
  maskMongoUri,
};
