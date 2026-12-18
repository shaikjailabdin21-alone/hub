const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { getJwtSecret } = require('../config/env');

const AUTH_COOKIE_NAME = 'hub_auth_token';

/**
 * Extract JWT token from Authorization Bearer header or HttpOnly auth cookie.
 * @param {import('express').Request} req
 * @returns {string|null}
 */
const extractTokenFromRequest = (req) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer && bearer !== 'null' && bearer !== 'undefined') {
      return bearer;
    }
  }

  const rawCookie = req.headers.cookie;
  if (rawCookie) {
    const pairs = rawCookie.split(';');
    for (const pair of pairs) {
      const idx = pair.indexOf('=');
      if (idx === -1) continue;
      const key = pair.slice(0, idx).trim();
      if (key === AUTH_COOKIE_NAME) {
        const val = decodeURIComponent(pair.slice(idx + 1).trim());
        if (val && val !== 'null' && val !== 'undefined') {
          return val;
        }
      }
    }
  }

  return null;
};

const protect = async (req, res, next) => {
  const token = extractTokenFromRequest(req);

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Access denied. No authorization token was provided.',
    });
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    const user = await User.findById(decoded.id)
      .select('-password -careerProfile -resetPasswordToken -resetPasswordExpire')
      .lean();

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'The user account associated with this token no longer exists.',
      });
    }

    req.user = { ...user, id: String(user._id) };
    return next();
  } catch (error) {
    console.error('[AuthMiddleware] Token error:', error.message);
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired authorization token. Please log in again.',
    });
  }
};

// Optional auth: attaches req.user if token is present, but doesn't block if not
const optionalAuth = async (req, res, next) => {
  const token = extractTokenFromRequest(req);
  if (token) {
    try {
      const decoded = jwt.verify(token, getJwtSecret());
      const user = await User.findById(decoded.id)
        .select('-password -careerProfile -resetPasswordToken -resetPasswordExpire')
        .lean();
      req.user = user ? { ...user, id: String(user._id) } : null;
    } catch (err) {
      req.user = null;
    }
  }
  next();
};

// Admin only middleware: checks req.user role is admin
const adminOnly = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    return next();
  }
  return res.status(403).json({
    success: false,
    message: 'Access denied: Platform Administrator privileges required.',
  });
};

module.exports = { protect, optionalAuth, adminOnly, AUTH_COOKIE_NAME };
