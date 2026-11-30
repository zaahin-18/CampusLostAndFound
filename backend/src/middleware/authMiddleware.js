const jwt = require('jsonwebtoken');
const User = require('../models/User');

/**
 * Protect routes: verify JWT and find user
 */
const protect = async (req, res, next) => {
  let token;

  // Get Authorization header strictly
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized to access this route'
    });
  }

  // Split by whitespace (handle single space or multiple spaces/tabs)
  const parts = authHeader.split(/\s+/);

  // Strictly require exactly two parts: Bearer and token
  if (parts.length !== 2) {
    return res.status(401).json({
      success: false,
      message: 'Invalid Authorization header format'
    });
  }

  const [scheme, tokenStr] = parts;

  // Scheme must be exactly 'Bearer' (case-sensitive)
  if (scheme !== 'Bearer') {
    return res.status(401).json({
      success: false,
      message: 'Invalid Authorization header format'
    });
  }

  // Token must be non-empty after trimming
  if (!tokenStr || tokenStr.trim() === '') {
    return res.status(401).json({
      success: false,
      message: 'Not authorized to access this route'
    });
  }

  token = tokenStr;

  // Check that JWT_SECRET exists before calling jwt.verify
  if (!process.env.JWT_SECRET) {
    console.error('JWT_SECRET environment variable is not configured');
    return res.status(500).json({
      success: false,
      message: 'Server configuration error: authentication not available'
    });
  }

  try {
    // Verify token with JWT secret from environment
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Find user by ID from JWT payload (excluding password by schema default)
    const user = await User.findById(decoded.id);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User not found'
      });
    }

    // Attach user to request object (password already excluded by schema)
    req.user = user;

    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Invalid token'
      });
    }

    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expired'
      });
    }

    // Any other unexpected errors (including database errors) return 500
    console.error('Authentication middleware error:', error.message);

    res.status(500).json({
      success: false,
      message: 'Server error during authentication'
    });
  }
};

protect.optional = (req, res, next) => {
  if (!req.headers.authorization) {
    return next();
  }

  return protect(req, res, next);
};

module.exports = protect;
