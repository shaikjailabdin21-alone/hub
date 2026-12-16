const crypto = require('crypto');

let ephemeralDevSecret = null;

const isProductionEnv = () =>
  process.env.NODE_ENV === 'production' || process.env.RENDER === 'true';

/**
 * Mask credentials in a MongoDB connection URI for safe logging.
 * @param {string} uri
 * @returns {string}
 */
const maskUri = (uri) => {
  if (!uri || typeof uri !== 'string') return '(unset)';
  return uri.replace(/(mongodb(?:\+srv)?:\/\/)([^/@]+@)/i, '$1***@');
};

/**
 * Retrieve JWT signing secret without embedding hardcoded fallback secrets in production.
 * @returns {string}
 */
const getJwtSecret = () => {
  const configured = (process.env.JWT_SECRET || '').trim();
  if (configured) {
    return configured;
  }

  if (isProductionEnv()) {
    throw new Error(
      'Missing required environment variable JWT_SECRET in production/Render environment.'
    );
  }

  if (!ephemeralDevSecret) {
    ephemeralDevSecret = crypto.randomBytes(32).toString('hex');
    console.warn(
      '[Env] Warning: JWT_SECRET is not set in backend/.env. Using an ephemeral runtime-only secret for development.'
    );
  }
  return ephemeralDevSecret;
};

/**
 * Validate required and recommended environment variables before server startup.
 * Fails fast on missing production/Render secrets or invalid URIs.
 * @returns {{ isProduction: boolean, port: number, mongoUri: string }}
 */
const validateEnv = () => {
  const isProduction = isProductionEnv();
  const rawUri = (process.env.MONGODB_URI || '').trim();
  const portRaw = process.env.PORT;
  const port = portRaw ? Number.parseInt(portRaw, 10) : 5000;

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT environment variable "${portRaw}". Expected an integer between 1 and 65535.`);
  }

  if (isProduction) {
    if (!rawUri) {
      throw new Error(
        'Missing required environment variable MONGODB_URI. Set it to your MongoDB Atlas URI in Render Environment Variables.'
      );
    }
    if (/\/\/(127\.0\.0\.1|localhost)(:|\/|$)/i.test(rawUri)) {
      throw new Error(
        `Invalid production MONGODB_URI "${maskUri(rawUri)}". Render/production cannot use localhost; configure your MongoDB Atlas connection string.`
      );
    }
  }

  const effectiveUri = rawUri || 'mongodb://127.0.0.1:27017/hub_learning';
  if (!/^mongodb(\+srv)?:\/\//i.test(effectiveUri)) {
    throw new Error(
      `Invalid MONGODB_URI "${maskUri(effectiveUri)}". URI must start with "mongodb://" or "mongodb+srv://".`
    );
  }

  // Warn if Atlas SRV URI omits an explicit database name (defaults to "test")
  if (/^mongodb\+srv:\/\/[^/]+\/?(\?|$)/i.test(effectiveUri)) {
    console.warn(
      '[Env] Warning: MONGODB_URI does not specify a database name after the host (e.g. /hub_learning). Mongoose will default to "test".'
    );
  }

  // Validate JWT secret availability
  getJwtSecret();

  if (isProduction && !(process.env.CLIENT_URL || '').trim()) {
    console.warn(
      '[Env] Warning: CLIENT_URL is not set in production. Set it to your deployed frontend URL.'
    );
  }

  console.log('[Env] Environment configuration verified:');
  console.log(`  - NODE_ENV: ${process.env.NODE_ENV || 'development'}${process.env.RENDER === 'true' ? ' (Render)' : ''}`);
  console.log(`  - PORT: ${port}`);
  console.log(`  - MONGODB_URI: ${maskUri(effectiveUri)}`);
  console.log(`  - JWT_SECRET: ${process.env.JWT_SECRET ? 'configured' : 'ephemeral-dev'}`);
  console.log(`  - ADMIN_EMAIL: ${process.env.ADMIN_EMAIL ? 'configured' : 'default'}`);
  console.log(`  - GEMINI_API_KEY: ${process.env.GEMINI_API_KEY ? 'configured' : 'not set (offline AI fallback active)'}`);

  return {
    isProduction,
    port,
    mongoUri: effectiveUri,
  };
};

module.exports = {
  validateEnv,
  getJwtSecret,
  isProductionEnv,
  maskUri,
};
