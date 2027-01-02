const crypto = require('crypto');
const mongoose = require('mongoose');
const router = require('express').Router();
const Dish = require('../models/Dish');
const Order = require('../models/Order');
const Shop = require('../models/Shop');
const Review = require('../models/Review');
const User = require('../models/User');
const { requireAuth } = require('../middleware/auth');
const events = require('../lib/events');
const log = require('../lib/log');
const { PRICING, calculateTotals, findCoupon } = require('../lib/pricing');
const { onSale } = require('../lib/shops');
const { readItems, readDelivery, readRequestId, text } = require('../lib/orderInput');
const { readReviews, refreshTotals } = require('../lib/reviews');
const { rateLimit } = require('../middleware/rateLimit');

const ESTIMATED_DELIVERY = '25–35 minutes';

const PAGE_SIZE = 10;

const orderLimit = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  keyOf: (req) => req.userId,
  message: 'That is a lot of orders in a short time. Please wait a few minutes.',
});

const newOrderNumber = () => String(crypto.randomInt(100000, 1000000));

router.use(requireAuth);

// POST /api/orders  { items: [{ dishId, quantity }], coupon?, requestId?, delivery: { name, address, phone, note? } }
router.post('/', orderLimit, async (req, res) => {
  const { quantities, error: itemsError } = readItems(req.body?.items);
  if (itemsError) return res.status(400).json({ message: itemsError });

  const { value: delivery, error: deliveryError } = readDelivery(req.body?.delivery);
  if (deliveryError) return res.status(400).json({ message: deliveryError });

  const couponCode = text(req.body?.coupon);
  const coupon = couponCode ? findCoupon(couponCode) : null;
  if (couponCode && !coupon) return res.status(400).json({ message: 'That promo code is not valid.' });

  // The browser retried after losing the first answer: return that order.
  const requestId = readRequestId(req.body?.requestId);
  const findRepeat = () => (requestId ? Order.findOne({ user: req.userId, requestId }) : null);
  const repeated = await findRepeat();
  if (repeated) return res.json({ order: repeated.toPublic() });

  // Prices always come from the database, never from the request.
  const dishes = await Dish.find({ ...await onSale(), slug: { $in: [...quantities.keys()] } });
  if (dishes.length !== quantities.size) {
    return res.status(409).json({ message: 'Some dishes in your cart are no longer available. Please check your cart.' });
  }

  // Keep the order the customer added them in.
  const bySlug = new Map(dishes.map((dish) => [dish.slug, dish]));
  const items = [...quantities].map(([slug, quantity]) => {
    const { restaurant, shop } = bySlug.get(slug);
    const { name, price } = bySlug.get(slug).current();
    return { dish: slug, name, restaurant, shop, price, quantity };
  });
  const shops = await Shop.find({ _id: { $in: items.map((item) => item.shop).filter(Boolean) } });
  const totals = calculateTotals(items, coupon);

  // Order numbers are short and random; retry in the rare case one is already taken.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const order = await Order.create({
        orderNumber: newOrderNumber(),
        user: req.userId,
        requestId,
        items,
        shops: shops.map((shop) => ({ shop: shop._id, owner: shop.owner, name: shop.name })),
        currency: PRICING.currency,
        coupon: coupon?.code,
        ...totals,
        delivery,
        statusHistory: [{ status: 'placed', at: new Date(), by: req.userId }],
        eta: ESTIMATED_DELIVERY,
      });
      // The order is placed at this point, so a failure here must not report an error.
      await User.updateOne({ _id: req.userId }, { lastDelivery: { address: delivery.address, phone: delivery.phone } })
        .catch((error) => log.error('Could not save the delivery details', { id: req.id, error: error.message }));
      events.orderChanged(order);
      return res.status(201).json({ order: order.toPublic() });
    } catch (error) {
      if (error.code !== 11000) throw error;
      // Two identical requests at the same moment: the other one won.
      const winner = await findRepeat();
      if (winner) return res.json({ order: winner.toPublic() });
    }
  }
  throw new Error('Could not allocate an order number');
});

// GET /api/orders?before=<createdAt>  ->  { orders, next }   (newest first; pass `next` as `before` for older ones)
router.get('/', async (req, res) => {
  const filter = { user: req.userId };
  if (req.query.before !== undefined) {
    const before = new Date(text(req.query.before));
    if (Number.isNaN(before.getTime())) return res.status(400).json({ message: 'That page of orders does not exist.' });
    filter.createdAt = { $lt: before };
  }
  const found = await Order.find(filter).sort({ createdAt: -1 }).limit(PAGE_SIZE + 1);
  const orders = found.slice(0, PAGE_SIZE);
  return res.json({
    orders: orders.map((order) => order.toPublic()),
    next: found.length > PAGE_SIZE ? orders.at(-1).createdAt : null,
  });
});

// POST /api/orders/:id/cancel  ->  { order }   (only until the kitchen starts)
router.post('/:id/cancel', async (req, res) => {
  const notFound = () => res.status(404).json({ message: 'We could not find that order.' });
  if (!mongoose.isValidObjectId(req.params.id)) return notFound();

  // One atomic step, so it cannot race with staff starting the order.
  const order = await Order.findOneAndUpdate(
    { _id: req.params.id, user: req.userId, status: 'placed' },
    { $set: { status: 'cancelled' }, $push: { statusHistory: { status: 'cancelled', at: new Date(), by: req.userId } } },
    { returnDocument: 'after' },
  );
  if (order) {
    events.orderChanged(order);
    return res.json({ order: order.toPublic() });
  }

  const exists = await Order.exists({ _id: req.params.id, user: req.userId });
  if (!exists) return notFound();
  return res.status(409).json({ message: 'This order can no longer be cancelled.' });
});

// POST /api/orders/:id/reviews  { reviews: [{ dishId, rating, comment? }] }  ->  { order }   (once, after delivery)
router.post('/:id/reviews', async (req, res) => {
  const order = mongoose.isValidObjectId(req.params.id)
    && await Order.findOne({ _id: req.params.id, user: req.userId });
  if (!order) return res.status(404).json({ message: 'We could not find that order.' });
  if (order.status !== 'delivered') return res.status(409).json({ message: 'You can rate an order once it is delivered.' });
  if (order.reviewedAt) return res.status(409).json({ message: 'You have already rated this order. Thank you!' });

  const { value: reviews, error } = readReviews(req.body?.reviews, order.items.map((item) => item.dish));
  if (error) return res.status(400).json({ message: error });

  // Upserts, so a retry after a failure half-way cannot count a rating twice.
  const author = req.user.name.split(/\s+/)[0];
  await Review.bulkWrite(reviews.map((review) => ({
    updateOne: {
      filter: { order: order._id, dish: review.dish },
      update: { $set: { user: req.user._id, author, rating: review.rating, comment: review.comment } },
      upsert: true,
    },
  })));
  await refreshTotals(reviews.map((review) => review.dish));
  order.reviewedAt = new Date();
  await order.save();
  events.menuChanged();
  return res.status(201).json({ order: order.toPublic() });
});

module.exports = router;
