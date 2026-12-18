const mongoose = require('mongoose');
const { isProductionEnv, maskUri } = require('./env');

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
 * Detect whether a connection string targets MongoDB Atlas.
 * @param {string} uri
 * @returns {boolean}
 */
const isAtlasUri = (uri) =>
  /^mongodb\+srv:/i.test(uri) || /\.mongodb\.net/i.test(uri || '');

/**
 * Pause execution for a bounded retry delay.
 * @param {number} ms
 * @returns {Promise<void>}
 */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Determine whether a MongoDB connection error is transient and worth retrying.
 * Authentication errors and invalid URIs fail fast instead of stalling Render deploys.
 * @param {Error} err
 * @returns {boolean}
 */
const isRetryableConnectionError = (err) => {
  const message = (err?.message || '').toLowerCase();
  const name = (err?.name || '').toLowerCase();

  if (
    err?.code === 8000 ||
    name.includes('mongoparseerror') ||
    message.includes('invalid scheme') ||
    message.includes('bad auth') ||
    message.includes('authentication failed') ||
    message.includes('auth failed') ||
    message.includes('querysrv enotfound')
  ) {
    return false;
  }
  return true;
};

/**
 * Print actionable diagnostics for local, MongoDB Atlas, and Render connection failures.
 * @param {Error} err
 * @param {string} maskedUri
 * @param {boolean} isAtlas
 */
const logConnectionTroubleshooting = (err, maskedUri, isAtlas) => {
  const msg = err?.message || 'Unknown error';
  const msgLower = msg.toLowerCase();

  console.error('\n[Database] ====================================================');
  console.error(`[Database] Failed to connect to MongoDB: ${maskedUri}`);
  console.error(`[Database] Error: ${msg}`);

  if (
    err?.code === 8000 ||
    msgLower.includes('bad auth') ||
    msgLower.includes('authentication failed') ||
    msgLower.includes('auth failed')
  ) {
    console.error('[Database] Cause: MongoDB Atlas authentication failed.');
    console.error('[Database] Fix:');
    console.error('  1. Verify username and password in Atlas -> Database Access.');
    console.error('  2. URL-encode special password characters (@ -> %40, : -> %3A, # -> %23, % -> %25).');
    console.error('  3. Ensure the database user has readWrite permissions on the target database.');
  } else if (
    msgLower.includes('whitelist') ||
    msgLower.includes('could not connect to any servers in your mongodb atlas cluster')
  ) {
    console.error('[Database] Cause: MongoDB Atlas cluster is unreachable or blocking your IP address.');
    console.error('[Database] Fix:');
    console.error('  1. In MongoDB Atlas -> Network Access -> Add IP Address:');
    console.error('     - Add your current local IP for development.');
    console.error('     - Add 0.0.0.0/0 (or Render outbound IPs) for Render cloud deployments.');
    console.error('  2. Confirm the Atlas M0/cluster is active and not paused.');
  } else if (msgLower.includes('querysrv')) {
    console.error('[Database] Cause: DNS SRV lookup failed for the MongoDB Atlas hostname.');
    console.error('[Database] Fix:');
    console.error('  1. Verify the cluster hostname copied from Atlas -> Connect -> Drivers.');
    console.error('  2. Check DNS connectivity / firewall rules for _mongodb._tcp SRV records.');
  } else if (msg.includes('ECONNREFUSED')) {
    console.error('[Database] Cause: No MongoDB server is accepting connections at the configured host/port.');
    if (isProductionEnv()) {
      console.error('[Database] Render Fix: Set MONGODB_URI to your MongoDB Atlas SRV string in Render Environment Variables.');
    } else {
      console.error('[Database] Arch Linux Quick Fix:');
      console.error('  - Docker (recommended): npm run db:up  (or: docker compose up -d mongodb)');
      console.error('  - Native AUR mongod:    yay -S mongodb-bin && sudo systemctl enable --now mongodb');
      console.error('  - Or configure MongoDB Atlas MONGODB_URI in backend/.env');
    }
  } else if (msg.includes('ENOTFOUND')) {
    console.error('[Database] Cause: MongoDB hostname could not be resolved. Check MONGODB_URI and DNS/network.');
  } else if (msgLower.includes('timed out') || msgLower.includes('serverselection')) {
    console.error('[Database] Cause: Connection timed out waiting for MongoDB server selection.');
    if (isAtlas) {
      console.error('[Database] Verify Atlas Network Access allowlist, credentials, and cluster status.');
    }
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
 * Connect to persistent MongoDB (Atlas or local) with bounded retries and timeout handling.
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

  const isProduction = isProductionEnv();
  const rawUri = (process.env.MONGODB_URI || '').trim();

  if (isProduction && !rawUri) {
    throw new Error(
      'MONGODB_URI is required in production/Render. Configure your MongoDB Atlas URI in environment variables.'
    );
  }

  if (!rawUri) {
    console.warn(
      `[Database] MONGODB_URI is not set in environment; defaulting to ${DEFAULT_LOCAL_URI}`
    );
  }

  const uri = rawUri || DEFAULT_LOCAL_URI;
  const maskedUri = maskUri(uri);
  const isAtlas = isAtlasUri(uri);

  if (!/^mongodb(\+srv)?:\/\//i.test(uri)) {
    throw new Error(
      `Invalid MONGODB_URI "${maskedUri}". URI must start with "mongodb://" or "mongodb+srv://".`
    );
  }

  if (isProduction && /\/\/(127\.0\.0\.1|localhost)(:|\/|$)/i.test(uri)) {
    throw new Error(
      `Invalid production MONGODB_URI "${maskedUri}". Localhost cannot be used on Render.`
    );
  }

  const maxRetries = parsePositiveInt(
    process.env.MONGODB_MAX_RETRIES,
    isProduction || isAtlas ? 3 : 5
  );
  const baseDelayMs = parsePositiveInt(process.env.MONGODB_RETRY_DELAY_MS, 2000);
  const serverSelectionTimeoutMS = parsePositiveInt(
    process.env.MONGODB_SERVER_SELECTION_TIMEOUT_MS,
    isProduction || isAtlas ? 20000 : 5000
  );

  const connectOptions = {
    serverSelectionTimeoutMS,
    connectTimeoutMS: isProduction || isAtlas ? 20000 : 10000,
    socketTimeoutMS: 45000,
    heartbeatFrequencyMS: 10000,
    maxPoolSize: 10,
    minPoolSize: 1,
    maxIdleTimeMS: 60000,
    autoIndex: !isProduction,
    retryWrites: true,
    w: 'majority',
    ...(isAtlas ? { compressors: ['zlib'] } : {}),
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
        if (isAtlas && mongoose.connection.name === 'test') {
          console.warn(
            '[Database] Connected to Atlas default "test" database. Specify /hub_learning in MONGODB_URI to isolate application data.'
          );
        }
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

    logConnectionTroubleshooting(lastError, maskedUri, isAtlas);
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
  maskMongoUri: maskUri,
};
