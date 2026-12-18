const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

// Load environment variables before importing DB, seed, routes, or services
dotenv.config({ path: path.join(__dirname, '.env') });

const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { validateEnv, isProductionEnv } = require('./config/env');
const { connectDB, disconnectDB, getDBStatus } = require('./config/database');
const compressionMiddleware = require('./middleware/compressionMiddleware');

const app = express();
const PORT = process.env.PORT ? Number.parseInt(process.env.PORT, 10) : 5000;

app.disable('x-powered-by');
app.set('etag', 'weak');

// Trust Render / reverse proxy headers for accurate protocol and IP detection
app.set('trust proxy', 1);

// Response compression + JSON body parsing
app.use(compressionMiddleware);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// Dynamic CORS configuration allowing local Vite dev/preview and deployed frontends with credentials
const parseOrigins = (val) =>
  (val || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);

const allowedOrigins = Array.from(
  new Set([
    ...parseOrigins(process.env.CLIENT_URL),
    ...parseOrigins(process.env.CORS_ORIGINS),
    ...parseOrigins(process.env.ALLOWED_ORIGINS),
    'https://jailuu.netlify.app',
    'https://hub-okzt.onrender.com',
    'http://localhost:3000',
    'http://localhost:4173',
    'http://localhost:5173',
    'http://localhost:5174',
    'http://localhost:5175',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:4173',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:5174',
    'http://127.0.0.1:5175',
  ])
);

const isAllowedOrigin = (origin) => {
  if (!origin) return true; // Non-browser tools, curl, health checks
  const normalized = origin.trim().replace(/\/+$/, '');
  if (allowedOrigins.includes(normalized)) return true;
  if (/^https:\/\/[a-z0-9-]+(?:--[a-z0-9-]+)?\.netlify\.app$/i.test(normalized)) return true;
  if (/^https:\/\/[a-z0-9-]+\.onrender\.com$/i.test(normalized)) return true;
  if (!isProductionEnv() && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/i.test(normalized)) return true;
  return false;
};

const corsOptions = {
  origin(origin, callback) {
    if (isAllowedOrigin(origin)) {
      return callback(null, true);
    }
    const corsError = new Error(`CORS policy blocked request from origin: ${origin}`);
    corsError.statusCode = 403;
    return callback(corsError);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// Ultra-lightweight health/ping endpoints for Render probe & cold-wake checks (zero DB overhead)
app.get(['/healthz', '/api/healthz', '/api/ping'], (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.status(200).json({
    status: 'ok',
    uptime: Math.round(process.uptime()),
  });
});

// API Root summary
app.get('/api', (req, res) => {
  res.status(200).json({
    status: 'online',
    service: 'Hub Learning Website API',
    health: '/api/health',
  });
});

// Health Check (includes active MongoDB state)
app.get('/api/health', (req, res) => {
  res.set('Cache-Control', 'no-store');
  const dbStatus = getDBStatus();
  res.status(dbStatus.connected ? 200 : 503).json({
    status: dbStatus.connected ? 'online' : 'degraded',
    service: 'Hub Learning Website API',
    mongo: dbStatus.connected ? 'connected' : 'disconnected',
    database: dbStatus.database,
    timestamp: new Date().toISOString(),
  });
});

let seedReady = false;
let seedPromise = null;

const runSeedInBackground = () => {
  if (seedReady) return Promise.resolve();
  if (seedPromise) return seedPromise;
  const seedData = require('./seed');
  seedPromise = seedData()
    .then(() => {
      seedReady = true;
    })
    .finally(() => {
      if (!seedReady) seedPromise = null;
    });
  return seedPromise;
};

// Fast-path guard: blocks only during initial milliseconds if baseline seed is still finishing
app.use('/api', (req, res, next) => {
  if (seedReady) return next();
  return runSeedInBackground()
    .then(() => next())
    .catch(next);
});

// Mount Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/hubs', require('./routes/hubRoutes'));
app.use('/api/topics', require('./routes/topicRoutes'));
app.use('/api/quizzes', require('./routes/quizRoutes'));
app.use('/api/quiz', require('./routes/quizRoutes'));
app.use('/api/progress', require('./routes/progressRoutes'));
app.use('/api/projects', require('./routes/projectRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api/activity', require('./routes/activityRoutes'));
app.use('/api/career', require('./routes/careerRoutes'));
app.use('/api/ai', require('./routes/aiRoutes'));

// 404 Handler for Unrecognized API Endpoints
app.use('/api/*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `API Route ${req.originalUrl} not found.`,
  });
});

// ---------- Serve Frontend in Production ----------
const frontendBuildPath = path.join(__dirname, '..', 'frontend', 'dist');

if (fs.existsSync(frontendBuildPath)) {
  app.use(express.static(frontendBuildPath));

  app.get('*', (req, res) => {
    res.sendFile(path.join(frontendBuildPath, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.status(200).json({
      status: 'online',
      service: 'Hub Learning Website Backend API',
      version: '1.0.0',
      health: '/api/health',
      endpoints: {
        health: '/api/health',
        auth: '/api/auth',
        hubs: '/api/hubs',
        topics: '/api/topics',
        quizzes: '/api/quizzes',
        projects: '/api/projects',
        progress: '/api/progress',
      },
      message: 'Backend server is running properly and ready for requests.',
    });
  });
}

// Global Error Handling Middleware
app.use((err, req, res, next) => {
  console.error('[Unhandled Server Error]:', err.stack || err.message);

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      message: 'Invalid JSON payload in request body.',
    });
  }

  const statusCode = err.statusCode || (res.statusCode === 200 ? 500 : res.statusCode);
  const isProduction = isProductionEnv();
  res.status(statusCode).json({
    success: false,
    message: err.message || 'An unexpected server error occurred.',
    ...(isProduction ? {} : { error: err.message, stack: err.stack }),
  });
});

let serverInstance = null;
let startupPromise = null;
let isShuttingDown = false;

/**
 * Bind Express HTTP server to primary port with fallback ports if busy.
 * Resolves only after HTTP listener is actively accepting connections.
 * @returns {Promise<import('http').Server>}
 */
const listenWithFallback = () => {
  const portsToTry = isProductionEnv()
    ? [PORT]
    : Array.from(new Set([PORT, 5001, 5002, 5005]));

  return new Promise((resolve, reject) => {
    let portIndex = 0;

    const tryNextPort = () => {
      const currentPort = portsToTry[portIndex];
      const server = app.listen(currentPort, () => {
        serverInstance = server;
        console.log('===============================================');
        console.log(`[Server] Hub Learning Backend running on port ${currentPort}.`);
        console.log(`[Server] API Endpoints available at: http://localhost:${currentPort}/api`);
        console.log('===============================================');
        resolve(server);
      });

      server.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
          portIndex++;
          if (portIndex < portsToTry.length) {
            console.warn(
              `[Server] Port ${currentPort} in use. Retrying on fallback port ${portsToTry[portIndex]}...`
            );
            tryNextPort();
          } else {
            reject(
              new Error(`Could not bind to any port (${portsToTry.join(', ')}). All ports occupied.`)
            );
          }
        } else {
          reject(err);
        }
      });
    };

    tryNextPort();
  });
};

/**
 * Initialize database connection, idempotent seed, cron jobs, and HTTP server in strict order.
 * @returns {Promise<import('http').Server>}
 */
const syncIndexesInBackground = () => {
  if (!isProductionEnv()) return;
  setImmediate(() => {
    Promise.all(
      mongoose.modelNames().map((name) => mongoose.model(name).createIndexes())
    )
      .then(() => console.log('[Database] Production indexes synchronized.'))
      .catch((err) => console.warn('[Database] Background index sync warning:', err.message));
  });
};

const startServer = async () => {
  if (serverInstance) return serverInstance;
  if (startupPromise) return startupPromise;

  startupPromise = (async () => {
    try {
      validateEnv();
      await connectDB();

      // Kick off idempotent seed verification alongside HTTP port bind so health probes answer immediately
      const pendingSeed = runSeedInBackground().catch((err) => {
        console.error('[Seed] Startup seed failed:', err.message);
      });

      const server = await listenWithFallback();

      setImmediate(() => {
        const { initWeeklyCron } = require('./services/schedulerService');
        initWeeklyCron();
        syncIndexesInBackground();
      });

      await pendingSeed;
      return server;
    } catch (err) {
      console.error(`[Server] Initialization failed: ${err.message}`);
      await disconnectDB().catch(() => {});
      throw err;
    } finally {
      startupPromise = null;
    }
  })();

  return startupPromise;
};

/**
 * Close HTTP server and database connections cleanly.
 * @param {string} signal
 */
const handleExit = async (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`\n[Server] Received ${signal || 'shutdown'}. Shutting down cleanly...`);
  try {
    const { stopWeeklyCron } = require('./services/schedulerService');
    stopWeeklyCron();
  } catch {}

  const forceTimer = setTimeout(() => {
    console.error('[Server] Forced exit after graceful shutdown timeout.');
    process.exit(1);
  }, 5000);
  forceTimer.unref();

  try {
    if (serverInstance) {
      await new Promise((resolve) => {
        serverInstance.close(() => resolve());
        if (typeof serverInstance.closeIdleConnections === 'function') {
          serverInstance.closeIdleConnections();
        }
      });
      serverInstance = null;
      console.log('[Server] HTTP server closed.');
    }
    await disconnectDB();
    clearTimeout(forceTimer);
    process.exit(0);
  } catch (err) {
    console.error('[Server] Error during graceful shutdown:', err.message);
    clearTimeout(forceTimer);
    process.exit(1);
  }
};

if (require.main === module) {
  process.on('SIGINT', () => handleExit('SIGINT'));
  process.on('SIGTERM', () => handleExit('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    console.error('[Server] Unhandled Promise Rejection:', reason);
  });

  startServer().catch(() => {
    process.exit(1);
  });
}

module.exports = app;
module.exports.startServer = startServer;
module.exports.handleExit = handleExit;
module.exports.allowedOrigins = allowedOrigins;
