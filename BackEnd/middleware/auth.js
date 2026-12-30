const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { jwtSecret, jwtExpiresIn } = require('../lib/config');

// `v` ties the token to the current password: changing it signs out other devices.
const signToken = (user) => jwt.sign({ id: user.id, v: user.tokenVersion ?? 0 }, jwtSecret, { expiresIn: jwtExpiresIn });

// Accepts "Authorization: Bearer <token>" and sets req.user and req.userId.
// The account is read on every request, so a changed role or password counts at once.
const requireAuth = async (req, res, next) => {
  const [scheme, token] = (req.get('authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ message: 'Please sign in to continue.' });
  }
  let payload;
  try {
    payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
  } catch {
    return res.status(401).json({ message: 'Your session has expired. Please sign in again.' });
  }

  const user = await User.findById(payload.id);
  if (!user) return res.status(401).json({ message: 'Your account no longer exists. Please sign in again.' });
  if ((payload.v ?? 0) !== (user.tokenVersion ?? 0)) {
    return res.status(401).json({ message: 'Your password was changed. Please sign in again.' });
  }
  req.user = user;
  req.userId = user.id;
  return next();
};

// Use after requireAuth.
const requireStaff = (req, res, next) => {
  if (req.user.role !== 'staff') return res.status(403).json({ message: 'This page is for restaurant staff.' });
  return next();
};

module.exports = { requireAuth, requireStaff, signToken };
