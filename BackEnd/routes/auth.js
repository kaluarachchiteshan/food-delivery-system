const router = require('express').Router();
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { readName, readEmail, readNewPassword, MAX_EMAIL_LENGTH } = require('../lib/accountInput');
const { text } = require('../lib/orderInput');
const { requireAuth, signToken } = require('../middleware/auth');
const { rateLimit } = require('../middleware/rateLimit');

const QUARTER_HOUR = 15 * 60 * 1000;
// Matches emails saved before they were stored lowercase.
const caseInsensitive = { locale: 'en', strength: 2 };
// Compared when no account matches, so both answers take equally long.
const UNKNOWN_ACCOUNT_HASH = bcrypt.hashSync('no account uses this', 10);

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
  const name = readName(req.body?.name);
  const email = readEmail(req.body?.email);
  const password = readNewPassword(req.body?.password);
  const error = name.error || email.error || password.error;
  if (error) return res.status(400).json({ message: error });

  const existingUser = await User.findOne({ email: email.value }).collation(caseInsensitive);
  if (existingUser) return res.status(409).json({ message: 'An account with this email already exists.' });

  try {
    const hashedPassword = await bcrypt.hash(password.value, 10);
    const user = await User.create({ name: name.value, email: email.value, password: hashedPassword });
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
  const matches = await bcrypt.compare(password, user?.password ?? UNKNOWN_ACCOUNT_HASH);
  if (!user || !matches) {
    return res.status(401).json({ message: 'Incorrect email or password.' });
  }

  req.resetRateLimit();
  return res.json({ token: signToken(user), user: user.toPublic() });
});

// GET /api/auth/me  ->  { user }   (checks that a saved token is still valid)
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user.toPublic() });
});

module.exports = router;
