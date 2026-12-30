const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const router = require('express').Router();
const User = require('../models/User');
const { readName, readNewPassword } = require('../lib/accountInput');
const { readAddress, text } = require('../lib/orderInput');
const { requireAuth, signToken } = require('../middleware/auth');
const { rateLimit } = require('../middleware/rateLimit');

const { MAX_ADDRESSES } = User;

const passwordLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyOf: (req) => req.userId,
  message: 'Too many attempts. Please wait 15 minutes and try again.',
});

router.use(requireAuth);

// PATCH /api/account  { name }  ->  { user }
router.patch('/', async (req, res) => {
  const { value: name, error } = readName(req.body?.name);
  if (error) return res.status(400).json({ message: error });
  req.user.name = name;
  await req.user.save();
  return res.json({ user: req.user.toPublic() });
});

// POST /api/account/password  { currentPassword, newPassword }  ->  { token, user }
// Signs out every other device; this one continues with the new token.
router.post('/password', passwordLimit, async (req, res) => {
  const current = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const { value: password, error } = readNewPassword(req.body?.newPassword);
  // 400, not 401: the session itself is fine.
  if (!(await bcrypt.compare(current, req.user.password))) {
    return res.status(400).json({ message: 'Your current password is not correct.' });
  }
  if (error) return res.status(400).json({ message: error });

  const hashedPassword = await bcrypt.hash(password, 10);
  const user = await User.findByIdAndUpdate(
    req.userId,
    { $set: { password: hashedPassword }, $inc: { tokenVersion: 1 } },
    { returnDocument: 'after' },
  );
  req.resetRateLimit();
  return res.json({ token: signToken(user), user: user.toPublic() });
});

// POST /api/account/addresses  { label, address, phone }  ->  { user }
router.post('/addresses', async (req, res) => {
  const label = text(req.body?.label);
  if (!label || label.length > 30) return res.status(400).json({ message: 'Please name this address, for example Home.' });
  const { value, error } = readAddress(req.body);
  if (error) return res.status(400).json({ message: error });

  // The limit is part of the update, so quick double clicks cannot pass it.
  const user = await User.findOneAndUpdate(
    { _id: req.userId, [`addresses.${MAX_ADDRESSES - 1}`]: { $exists: false } },
    { $push: { addresses: { label, ...value } } },
    { returnDocument: 'after' },
  );
  if (!user) return res.status(409).json({ message: `You can save up to ${MAX_ADDRESSES} addresses. Remove one first.` });
  return res.status(201).json({ user: user.toPublic() });
});

// DELETE /api/account/addresses/:id  ->  { user }
router.delete('/addresses/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Address not found.' });
  const user = await User.findByIdAndUpdate(
    req.userId,
    { $pull: { addresses: { _id: req.params.id } } },
    { returnDocument: 'after' },
  );
  return res.json({ user: user.toPublic() });
});

module.exports = router;
