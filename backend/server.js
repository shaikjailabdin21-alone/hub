const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

// Load environment variables before importing DB, seed, routes, or services
dotenv.config({ path: path.join(__dirname, '.env') });

const express = require('express');
const cors = require('cors');
const { validateEnv, isProductionEnv } = require('./config/env');
const { connectDB, disconnectDB, getDBStatus } = require('./config/database');
const seedData = require('./seed');
const { initWeeklyCron, stopWeeklyCron } = require('./services/schedulerService');

const app = express();
const PORT = process.env.PORT ? Number.parseInt(process.env.PORT, 10) : 5000;

// Middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Dynamic CORS configuration allowing localhost Vite dev server and deployed client
const allowedOrigins = [
  process.env.CLIENT_URL || 'http://localhost:5173',
  'https://jailuu.netlify.app',
  'http://localhost:3000',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
  'http://127.0.0.1:5175',
];

app.use(
  cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// API Root summary
app.get('/api', (req, res) => {
  res.status(200).json({
    status: 'online',
    service: 'Hub Learning Website API',
    health: '/api/health',
  });
});

// Health Check
app.get('/api/health', (req, res) => {
  const dbStatus = getDBStatus();
  res.status(dbStatus.connected ? 200 : 503).json({
    status: dbStatus.connected ? 'online' : 'degraded',
    service: 'Hub Learning Website API',
    mongo: dbStatus.connected ? 'connected' : 'disconnected',
    database: dbStatus.database,
    timestamp: new Date().toISOString(),
  });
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

  const statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  const isProduction = process.env.NODE_ENV === 'production';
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
const startServer = async () => {
  if (serverInstance) return serverInstance;
  if (startupPromise) return startupPromise;

  startupPromise = (async () => {
    try {
      validateEnv();
      await connectDB();
      await seedData();
      initWeeklyCron();
      return await listenWithFallback();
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
  stopWeeklyCron();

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
