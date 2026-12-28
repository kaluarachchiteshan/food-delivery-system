const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { jwtSecret } = require('../lib/config');

// Accepts "Authorization: Bearer <token>" and sets req.userId.
const requireAuth = (req, res, next) => {
  const [scheme, token] = (req.get('authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ message: 'Please sign in to continue.' });
  }
  try {
    const payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
    req.userId = payload.id;
    return next();
  } catch {
    return res.status(401).json({ message: 'Your session has expired. Please sign in again.' });
  }
};

// Use after requireAuth. The role is read from the database on every request,
// so removing it takes effect at once.
const requireStaff = async (req, res, next) => {
  const user = await User.findById(req.userId);
  if (user?.role !== 'staff') return res.status(403).json({ message: 'This page is for restaurant staff.' });
  return next();
};

module.exports = { requireAuth, requireStaff };
