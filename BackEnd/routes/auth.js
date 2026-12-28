const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { jwtSecret, jwtExpiresIn } = require('../lib/config');
const { requireAuth } = require('../middleware/auth');
const { rateLimit } = require('../middleware/rateLimit');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;
const MIN_PASSWORD_LENGTH = 6;
// bcrypt ignores everything after 72 bytes, so longer passwords would be misleading.
const MAX_PASSWORD_BYTES = 72;
const QUARTER_HOUR = 15 * 60 * 1000;

// Only plain strings reach the database, so a JSON object cannot become a query operator.
const text = (value) => (typeof value === 'string' ? value.trim() : '');
// Matches emails saved before they were stored lowercase.
const caseInsensitive = { locale: 'en', strength: 2 };

const signToken = (user) => jwt.sign({ id: user.id }, jwtSecret, { expiresIn: jwtExpiresIn });

// Per account and address, so people behind one shared address do not block each other.
const loginLimit = rateLimit({
  windowMs: QUARTER_HOUR,
  max: 10,
  keyOf: (req) => `${req.ip} ${text(req.body?.email).toLowerCase().slice(0, MAX_EMAIL_LENGTH)}`,
  message: 'Too many sign-in attempts. Please wait 15 minutes and try again.',
});
const registerLimit = rateLimit({
  windowMs: QUARTER_HOUR,
  max: 30,
  keyOf: (req) => req.ip,
  message: 'Too many new accounts from this network. Please try again later.',
});

// POST /api/auth/register  { name, email, password }  ->  { token, user }
router.post('/register', registerLimit, async (req, res) => {
  const name = text(req.body?.name);
  const email = text(req.body?.email).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!name || name.length > 80) return res.status(400).json({ message: 'Please enter your name.' });
  if (email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) return res.status(400).json({ message: 'Please enter a valid email address.' });
  if (password.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({ message: `Passwords need at least ${MIN_PASSWORD_LENGTH} characters.` });
  }
  if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) {
    return res.status(400).json({ message: `Please use a password of at most ${MAX_PASSWORD_BYTES} characters.` });
  }

  const existingUser = await User.findOne({ email }).collation(caseInsensitive);
  if (existingUser) return res.status(409).json({ message: 'An account with this email already exists.' });

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, password: hashedPassword });
    return res.status(201).json({ token: signToken(user), user: user.toPublic() });
  } catch (error) {
    // Two sign-ups with the same email at the same moment: the unique index rejects one.
    if (error.code === 11000) return res.status(409).json({ message: 'An account with this email already exists.' });
    throw error;
  }
});

// POST /api/auth/login  { email, password }  ->  { token, user }
router.post('/login', loginLimit, async (req, res) => {
  const email = text(req.body?.email).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || !password) return res.status(400).json({ message: 'Please enter your email and password.' });

  const user = await User.findOne({ email }).collation(caseInsensitive);
  // One message for both cases, so the form does not reveal which emails have accounts.
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ message: 'Incorrect email or password.' });
  }

  req.resetRateLimit();
  return res.json({ token: signToken(user), user: user.toPublic() });
});

// GET /api/auth/me  ->  { user }   (checks that a saved token is still valid)
router.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) return res.status(401).json({ message: 'Your account no longer exists. Please sign in again.' });
  return res.json({ user: user.toPublic() });
});

module.exports = router;
