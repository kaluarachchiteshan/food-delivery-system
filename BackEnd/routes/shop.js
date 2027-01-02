const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const Dish = require('../models/Dish');
const Order = require('../models/Order');
const Photo = require('../models/Photo');
const Shop = require('../models/Shop');
const events = require('../lib/events');
const { readAddress } = require('../lib/orderInput');
const { ACTIVE_STATUSES, NEXT_SHOP_STATUS } = require('../lib/orderStatus');
const { CATEGORIES, TIMES, readShop, readNewDish, readDishChanges, imageType } = require('../lib/shopInput');
const { nameKeyOf } = require('../lib/shopName');
const { isHouseKitchen } = require('../lib/shops');
const { requireAuth } = require('../middleware/auth');
const { rateLimit } = require('../middleware/rateLimit');

const router = express.Router();

const MAX_DISHES = 60;
// Nginx lets 1 MB through. The browser makes photos much smaller than this first.
const MAX_PHOTO = '600kb';
// Shop dishes come after the dishes of our own kitchens.
const SORT_ORDER = 1000;

const changeLimit = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 200,
  keyOf: (req) => req.userId,
  message: 'That is a lot of changes in a short time. Please wait a few minutes.',
});

router.use(requireAuth);
router.use((req, res, next) => (req.method === 'GET' ? next() : changeLimit(req, res, next)));

// GET /api/shop  ->  { shop, categories, times }   (shop is null before registering)
router.get('/', async (req, res) => {
  const shop = await Shop.findOne({ owner: req.userId });
  res.json({ shop: shop?.toPublic() ?? null, categories: CATEGORIES, times: TIMES });
});

// POST /api/shop  { name, address, phone }  ->  { shop }   (registers, or asks again after a rejection)
router.post('/', async (req, res) => {
  const { value, error } = readShop(req.body);
  if (error) return res.status(400).json({ message: error });
  const nameTaken = () => res.status(409).json({ message: 'Another kitchen already has this name. Please choose a different one.' });
  if (await isHouseKitchen(value.nameKey)) return nameTaken();

  try {
    const again = await Shop.findOneAndUpdate(
      { owner: req.userId, status: 'rejected' },
      { $set: { ...value, status: 'pending' }, $unset: { reason: 1 } },
      { returnDocument: 'after' },
    );
    const shop = again ?? await Shop.create({ ...value, owner: req.userId });
    if (again) await Dish.updateMany({ shop: shop._id }, { restaurant: shop.name });
    events.shopChanged(shop);
    return res.status(201).json({ shop: shop.toPublic() });
  } catch (failure) {
    if (failure.code !== 11000) throw failure;
    if (failure.keyPattern?.owner) return res.status(409).json({ message: 'You have already registered a shop.' });
    return nameTaken();
  }
});

// PATCH /api/shop  { address, phone }  ->  { shop }   (the name stays as staff approved it)
router.patch('/', async (req, res) => {
  const { value, error } = readAddress(req.body);
  if (error) return res.status(400).json({ message: error });
  const shop = await Shop.findOneAndUpdate({ owner: req.userId }, { $set: value }, { returnDocument: 'after' });
  if (!shop) return res.status(404).json({ message: 'You have not registered a shop yet.' });
  return res.json({ shop: shop.toPublic() });
});

// Everything below is for the owner of an approved shop, and only ever touches that shop.
router.use(async (req, res, next) => {
  const shop = await Shop.findOne({ owner: req.userId });
  if (shop?.status !== 'approved') return res.status(403).json({ message: 'Your shop needs to be approved first.' });
  req.shop = shop;
  return next();
});

const dishForShop = (dish) => ({ ...dish.toPublic(), available: dish.available });
const dishNotFound = (res) => res.status(404).json({ message: 'Dish not found.' });

// GET /api/shop/dishes  ->  { dishes }   (including sold-out ones, newest first)
router.get('/dishes', async (req, res) => {
  const dishes = await Dish.find({ shop: req.shop._id }).sort({ createdAt: -1 });
  res.json({ dishes: dishes.map(dishForShop) });
});

// POST /api/shop/dishes  { name, description, price, category, time }  ->  { dish }
router.post('/dishes', async (req, res) => {
  const { value, error } = readNewDish(req.body);
  if (error) return res.status(400).json({ message: error });
  if (await Dish.countDocuments({ shop: req.shop._id }) >= MAX_DISHES) {
    return res.status(409).json({ message: `A shop can have at most ${MAX_DISHES} dishes. Please delete one first.` });
  }
  const dish = await Dish.create({
    ...value,
    // The random end keeps it apart from every other dish, also from ones added to data/menu.js later.
    slug: `${nameKeyOf(value.name) || 'dish'}-${crypto.randomBytes(5).toString('hex')}`,
    shop: req.shop._id,
    restaurant: req.shop.name,
    sortOrder: SORT_ORDER,
  });
  events.menuChanged();
  return res.status(201).json({ dish: dishForShop(dish) });
});

// PATCH /api/shop/dishes/:slug  { name?, description?, price?, category?, time?, available? }  ->  { dish }
router.patch('/dishes/:slug', async (req, res) => {
  const { value, error } = readDishChanges(req.body);
  if (error) return res.status(400).json({ message: error });
  const dish = await Dish.findOne({ slug: req.params.slug, shop: req.shop._id });
  if (!dish) return dishNotFound(res);
  dish.set(value);
  // The owner's newest text or price replaces a correction by staff.
  for (const field of ['name', 'description', 'price']) if (field in value) dish.set(`overrides.${field}`, undefined);
  await dish.save();
  events.menuChanged();
  return res.json({ dish: dishForShop(dish) });
});

// PUT /api/shop/dishes/:slug/photo  (the image itself as the body)  ->  { dish }
router.put('/dishes/:slug/photo', express.raw({ type: () => true, limit: MAX_PHOTO }), async (req, res) => {
  const type = imageType(req.body);
  if (!type) return res.status(400).json({ message: 'Please choose a JPEG, PNG or WebP photo.' });
  const dish = await Dish.findOne({ slug: req.params.slug, shop: req.shop._id });
  if (!dish) return dishNotFound(res);
  const before = dish.image;
  const photo = await Photo.create({ shop: req.shop._id, type, data: req.body });
  dish.image = `upload/${photo.id}`;
  await dish.save();
  if (before) await Photo.deleteOne({ _id: before.slice('upload/'.length), shop: req.shop._id });
  events.menuChanged();
  return res.json({ dish: dishForShop(dish) });
});

// DELETE /api/shop/dishes/:slug  ->  { deleted }   (past orders keep their own copy of name and price)
router.delete('/dishes/:slug', async (req, res) => {
  const dish = await Dish.findOneAndDelete({ slug: req.params.slug, shop: req.shop._id });
  if (!dish) return dishNotFound(res);
  if (dish.image) await Photo.deleteOne({ _id: dish.image.slice('upload/'.length), shop: req.shop._id });
  events.menuChanged();
  return res.json({ deleted: dish.slug });
});

// What a shop sees of an order: its own dishes and what to call the customer.
// The address, phone number and other kitchens' dishes stay with staff, who deliver.
const orderForShop = (order, shop) => {
  const { orderNumber, createdAt, dueAt, status, delivery, items } = order.toPublic();
  const own = items.filter((item, index) => order.items[index].shop?.equals(shop._id));
  const part = order.shops.find((entry) => entry.shop.equals(shop._id));
  return {
    id: order.id,
    orderNumber,
    createdAt,
    dueAt,
    status,
    customer: delivery.name.split(/\s+/)[0],
    items: own.map(({ dish, name, price, quantity }) => ({ dish, name, price, quantity })),
    itemCount: own.reduce((count, item) => count + item.quantity, 0),
    total: own.reduce((sum, item) => sum + item.price * item.quantity, 0),
    shopStatus: part.status,
    nextStatus: ['placed', 'preparing'].includes(status) ? NEXT_SHOP_STATUS[part.status] : null,
  };
};

// GET /api/shop/orders  ->  { active, recent }   (open orders oldest first, then the latest closed ones)
router.get('/orders', async (req, res) => {
  const [active, recent] = await Promise.all([
    Order.find({ 'shops.shop': req.shop._id, status: { $in: ACTIVE_STATUSES } }).sort({ createdAt: 1 }).limit(100),
    Order.find({ 'shops.shop': req.shop._id, status: { $nin: ACTIVE_STATUSES } }).sort({ createdAt: -1 }).limit(20),
  ]);
  const forShop = (order) => orderForShop(order, req.shop);
  res.json({ active: active.map(forShop), recent: recent.map(forShop) });
});

// PATCH /api/shop/orders/:id  { status: 'preparing' | 'ready' }  ->  { order }
router.patch('/orders/:id', async (req, res) => {
  const { status } = req.body ?? {};
  const from = Object.keys(NEXT_SHOP_STATUS).find((key) => status && NEXT_SHOP_STATUS[key] === status);
  if (!from) return res.status(400).json({ message: 'That is not a valid order status.' });
  const notFound = () => res.status(404).json({ message: 'Order not found.' });
  if (!mongoose.isValidObjectId(req.params.id)) return notFound();

  // Each update is one atomic step, so it cannot race with a cancellation.
  const move = (orderStatus, change) => Order.findOneAndUpdate(
    { _id: req.params.id, status: orderStatus, shops: { $elemMatch: { shop: req.shop._id, status: from } } },
    change,
    { returnDocument: 'after' },
  );
  const set = { 'shops.$.status': status };
  // The first shop to start also starts the order, so the customer can no longer cancel it.
  const order = await move('placed', {
    $set: { ...set, status: 'preparing' },
    $push: { statusHistory: { status: 'preparing', at: new Date(), by: req.userId } },
  }) ?? await move('preparing', { $set: set });
  if (order) {
    events.orderChanged(order);
    return res.json({ order: orderForShop(order, req.shop) });
  }

  if (!await Order.exists({ _id: req.params.id, 'shops.shop': req.shop._id })) return notFound();
  return res.status(409).json({ message: 'This order has already moved on. The list has been refreshed.' });
});

module.exports = router;
