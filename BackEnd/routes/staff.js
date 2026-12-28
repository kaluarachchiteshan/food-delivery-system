const mongoose = require('mongoose');
const router = require('express').Router();
const Dish = require('../models/Dish');
const Order = require('../models/Order');
const { requireAuth, requireStaff } = require('../middleware/auth');
const { ACTIVE_STATUSES, NEXT_STATUSES, statusesBefore } = require('../lib/orderStatus');

router.use(requireAuth, requireStaff);

const orderForStaff = (order) => ({ ...order.toPublic(), nextStatuses: NEXT_STATUSES[order.status] });
const dishForStaff = (dish) => ({ ...dish.toPublic(), available: dish.available });

// GET /api/staff/orders  ->  { active, recent }   (open orders oldest first, then the latest closed ones)
router.get('/orders', async (req, res) => {
  const [active, recent] = await Promise.all([
    Order.find({ status: { $in: ACTIVE_STATUSES } }).sort({ createdAt: 1 }).limit(100),
    Order.find({ status: { $nin: ACTIVE_STATUSES } }).sort({ updatedAt: -1 }).limit(20),
  ]);
  res.json({ active: active.map(orderForStaff), recent: recent.map(orderForStaff) });
});

// PATCH /api/staff/orders/:id  { status }  ->  { order }
router.patch('/orders/:id', async (req, res) => {
  const status = typeof req.body?.status === 'string' ? req.body.status : '';
  const allowedFrom = statusesBefore(status);
  if (!allowedFrom.length) return res.status(400).json({ message: 'That is not a valid order status.' });
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Order not found.' });

  // Matching on the current status makes the step atomic: no skipped or repeated steps.
  const order = await Order.findOneAndUpdate(
    { _id: req.params.id, status: { $in: allowedFrom } },
    { $set: { status }, $push: { statusHistory: { status, at: new Date() } } },
    { returnDocument: 'after' },
  );
  if (order) return res.json({ order: orderForStaff(order) });

  const exists = await Order.exists({ _id: req.params.id });
  if (!exists) return res.status(404).json({ message: 'Order not found.' });
  return res.status(409).json({ message: 'This order has already moved on. The list has been refreshed.' });
});

// GET /api/staff/dishes  ->  { dishes }   (including sold-out ones)
router.get('/dishes', async (req, res) => {
  const dishes = await Dish.find().sort({ sortOrder: 1, name: 1 });
  res.json({ dishes: dishes.map(dishForStaff) });
});

// PATCH /api/staff/dishes/:slug  { available }  ->  { dish }
router.patch('/dishes/:slug', async (req, res) => {
  if (typeof req.body?.available !== 'boolean') {
    return res.status(400).json({ message: 'Send available as true or false.' });
  }
  const dish = await Dish.findOneAndUpdate(
    { slug: req.params.slug },
    { $set: { available: req.body.available } },
    { returnDocument: 'after' },
  );
  if (!dish) return res.status(404).json({ message: 'Dish not found.' });
  return res.json({ dish: dishForStaff(dish) });
});

module.exports = router;
