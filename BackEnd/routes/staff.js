const mongoose = require('mongoose');
const router = require('express').Router();
const Dish = require('../models/Dish');
const Shop = require('../models/Shop');
const Order = require('../models/Order');
const { requireAuth, requireStaff } = require('../middleware/auth');
const events = require('../lib/events');
const { text } = require('../lib/orderInput');
const { buildReport } = require('../lib/report');
const { ACTIVE_STATUSES, NEXT_STATUSES, statusesBefore } = require('../lib/orderStatus');

router.use(requireAuth, requireStaff);

const orderForStaff = (order) => ({
  ...order.toPublic(),
  nextStatuses: NEXT_STATUSES[order.status],
  shops: order.shops.map(({ name, status }) => ({ name, status })),
});
const dishForStaff = (dish) => ({ ...dish.toPublic(), available: dish.available, original: { name: dish.name, description: dish.description, price: dish.price } });
const REPORT_DAYS = [7, 30];
const MAX_PRICE = 100000;

// GET /api/staff/report?days=7  ->  sales per day, best sellers, delivery speed
router.get('/report', async (req, res) => {
  const days = Number(req.query.days ?? 7);
  if (!REPORT_DAYS.includes(days)) return res.status(400).json({ message: 'Choose a report of 7 or 30 days.' });
  return res.json(await buildReport(days));
});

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
    { $set: { status }, $push: { statusHistory: { status, at: new Date(), by: req.userId } } },
    { returnDocument: 'after' },
  );
  if (order) {
    events.orderChanged(order);
    return res.json({ order: orderForStaff(order) });
  }

  const exists = await Order.exists({ _id: req.params.id });
  if (!exists) return res.status(404).json({ message: 'Order not found.' });
  return res.status(409).json({ message: 'This order has already moved on. The list has been refreshed.' });
});

// GET /api/staff/dishes  ->  { dishes }   (including sold-out ones)
router.get('/dishes', async (req, res) => {
  const dishes = await Dish.find().sort({ sortOrder: 1, name: 1 });
  res.json({ dishes: dishes.map(dishForStaff) });
});

// Reads the fields staff may change. A field set back to the original drops its override.
const readDishChanges = (body, dish) => {
  const changes = {};
  if (body?.available !== undefined) {
    if (typeof body.available !== 'boolean') return { error: 'Send available as true or false.' };
    changes.available = body.available;
  }
  const override = (field, value) => { changes[`overrides.${field}`] = value === dish[field] ? undefined : value; };
  if (body?.name !== undefined) {
    const name = text(body.name);
    if (!name || name.length > 60) return { error: 'Please enter a dish name of at most 60 characters.' };
    override('name', name);
  }
  if (body?.description !== undefined) {
    const description = text(body.description);
    if (!description || description.length > 200) return { error: 'Please enter a description of at most 200 characters.' };
    override('description', description);
  }
  if (body?.price !== undefined) {
    if (!Number.isInteger(body.price) || body.price < 1 || body.price > MAX_PRICE) {
      return { error: `Please enter a price in whole rupees, up to ${MAX_PRICE}.` };
    }
    override('price', body.price);
  }
  return Object.keys(changes).length ? { changes } : { error: 'There is nothing to change.' };
};

// PATCH /api/staff/dishes/:slug  { available?, name?, description?, price? }  ->  { dish }
router.patch('/dishes/:slug', async (req, res) => {
  const dish = await Dish.findOne({ slug: req.params.slug });
  if (!dish) return res.status(404).json({ message: 'Dish not found.' });
  const { changes, error } = readDishChanges(req.body, dish);
  if (error) return res.status(400).json({ message: error });
  dish.set(changes);
  await dish.save();
  events.menuChanged();
  return res.json({ dish: dishForStaff(dish) });
});

// GET /api/staff/shops  ->  { shops }   (new registrations first)
router.get('/shops', async (req, res) => {
  const shops = await Shop.find().sort({ createdAt: 1 }).populate('owner', 'name email');
  const order = ['pending', 'approved', 'rejected'];
  shops.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  res.json({ shops: shops.map((shop) => ({ ...shop.toPublic(), owner: { name: shop.owner?.name, email: shop.owner?.email } })) });
});

// PATCH /api/staff/shops/:id  { status: 'approved' | 'rejected', reason? }  ->  { shop }
// Rejecting an approved shop takes its dishes off the menu until it is approved again.
router.patch('/shops/:id', async (req, res) => {
  const { status } = req.body ?? {};
  const reason = text(req.body?.reason);
  if (!['approved', 'rejected'].includes(status)) return res.status(400).json({ message: 'Approve or reject the shop.' });
  if (status === 'rejected' && (!reason || reason.length > 300)) {
    return res.status(400).json({ message: 'Please tell the owner why, in at most 300 characters.' });
  }
  const shop = mongoose.isValidObjectId(req.params.id) && await Shop.findByIdAndUpdate(
    req.params.id,
    status === 'approved' ? { $set: { status }, $unset: { reason: 1 } } : { $set: { status, reason } },
    { returnDocument: 'after' },
  );
  if (!shop) return res.status(404).json({ message: 'Shop not found.' });
  events.shopChanged(shop);
  events.menuChanged();
  return res.json({ shop: shop.toPublic() });
});

module.exports = router;
