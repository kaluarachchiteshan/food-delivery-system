const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { jwtSecret, jwtExpiresIn } = require('../lib/config');
const { requireAuth } = require('../middleware/auth');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 6;

// Only plain strings reach the database, so a JSON object cannot become a query operator.
const text = (value) => (typeof value === 'string' ? value.trim() : '');
// Matches emails saved before they were stored lowercase.
const caseInsensitive = { locale: 'en', strength: 2 };

const signToken = (user) => jwt.sign({ id: user.id }, jwtSecret, { expiresIn: jwtExpiresIn });

// POST /api/auth/register  { name, email, password }
router.post('/register', async (req, res) => {
  const name = text(req.body?.name);
  const email = text(req.body?.email).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!name || name.length > 80) return res.status(400).json({ message: 'Please enter your name.' });
  if (!EMAIL_PATTERN.test(email)) return res.status(400).json({ message: 'Please enter a valid email address.' });
  if (password.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({ message: `Passwords need at least ${MIN_PASSWORD_LENGTH} characters.` });
  }

  const existingUser = await User.findOne({ email }).collation(caseInsensitive);
  if (existingUser) return res.status(409).json({ message: 'An account with this email already exists.' });

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    await User.create({ name, email, password: hashedPassword });
  } catch (error) {
    // Two sign-ups with the same email at the same moment: the unique index rejects one.
    if (error.code === 11000) return res.status(409).json({ message: 'An account with this email already exists.' });
    throw error;
  }

  return res.status(201).json({ message: 'Account created. Please sign in.' });
});

// POST /api/auth/login  { email, password }  ->  { token, user }
router.post('/login', async (req, res) => {
  const email = text(req.body?.email).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || !password) return res.status(400).json({ message: 'Please enter your email and password.' });

  const user = await User.findOne({ email }).collation(caseInsensitive);
  // One message for both cases, so the form does not reveal which emails have accounts.
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ message: 'Incorrect email or password.' });
  }

  return res.json({ token: signToken(user), user: user.toPublic() });
});

// GET /api/auth/me  ->  { user }   (checks that a saved token is still valid)
router.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) return res.status(401).json({ message: 'Your account no longer exists. Please sign in again.' });
  return res.json({ user: user.toPublic() });
});

module.exports = router;
