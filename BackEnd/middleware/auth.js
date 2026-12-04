const jwt = require('jsonwebtoken');
const { jwtSecret } = require('../lib/config');

// Accepts "Authorization: Bearer <token>" and sets req.userId.
const requireAuth = (req, res, next) => {
  const [scheme, token] = (req.get('authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ message: 'Please sign in to continue.' });
  }
  try {
    const payload = jwt.verify(token, jwtSecret);
    req.userId = payload.id;
    return next();
  } catch {
    return res.status(401).json({ message: 'Your session has expired. Please sign in again.' });
  }
};

module.exports = { requireAuth };
