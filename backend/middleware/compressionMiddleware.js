const zlib = require('zlib');

const COMPRESSIBLE_CONTENT_TYPE_RE = /^(application\/(json|javascript)|text\/|image\/svg\+xml)/i;
const MIN_COMPRESS_BYTES = 1024;

/**
 * Lightweight zero-dependency gzip compression middleware for JSON/text responses.
 */
const compressionMiddleware = (req, res, next) => {
  if (req.method === 'HEAD' || req.headers['x-no-compression']) {
    return next();
  }

  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  const useGzip = /\bgzip\b/i.test(acceptEncoding);
  if (!useGzip) {
    return next();
  }

  const origSend = res.send.bind(res);

  res.send = (body) => {
    if (
      res.headersSent ||
      res.statusCode === 204 ||
      res.statusCode === 304 ||
      res.getHeader('Content-Encoding') ||
      body == null
    ) {
      return origSend(body);
    }

    let rawBuffer = null;
    if (Buffer.isBuffer(body)) {
      rawBuffer = body;
    } else if (typeof body === 'string') {
      if (!res.getHeader('Content-Type')) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
      }
      rawBuffer = Buffer.from(body, 'utf8');
    } else if (typeof body === 'object') {
      if (!res.getHeader('Content-Type')) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      rawBuffer = Buffer.from(JSON.stringify(body), 'utf8');
    }

    const contentType = String(res.getHeader('Content-Type') || '');
    if (!rawBuffer || rawBuffer.length < MIN_COMPRESS_BYTES || !COMPRESSIBLE_CONTENT_TYPE_RE.test(contentType)) {
      return origSend(body);
    }

    const cacheControl = String(res.getHeader('Cache-Control') || '');
    if (/no-transform/i.test(cacheControl)) {
      return origSend(body);
    }

    const compressed = zlib.gzipSync(rawBuffer, { level: zlib.constants.Z_BEST_SPEED });
    if (compressed.length >= rawBuffer.length) {
      return origSend(body);
    }

    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Content-Length', compressed.length);
    return origSend(compressed);
  };

  return next();
};

module.exports = compressionMiddleware;
