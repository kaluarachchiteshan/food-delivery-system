const crypto = require('crypto');
const mongoose = require('mongoose');
const router = require('express').Router();
const Dish = require('../models/Dish');
const Order = require('../models/Order');
const User = require('../models/User');
const { requireAuth } = require('../middleware/auth');
const { PRICING, calculateTotals, findCoupon } = require('../lib/pricing');
const { readItems, readDelivery, readRequestId, text } = require('../lib/orderInput');

const ESTIMATED_DELIVERY = '25–35 minutes';

const newOrderNumber = () => String(crypto.randomInt(100000, 1000000));

router.use(requireAuth);

// POST /api/orders  { items: [{ dishId, quantity }], coupon?, requestId?, delivery: { name, address, phone, note? } }
router.post('/', async (req, res) => {
  const { quantities, error: itemsError } = readItems(req.body?.items);
  if (itemsError) return res.status(400).json({ message: itemsError });

  const { value: delivery, error: deliveryError } = readDelivery(req.body?.delivery);
  if (deliveryError) return res.status(400).json({ message: deliveryError });

  const couponCode = text(req.body?.coupon);
  const coupon = couponCode ? findCoupon(couponCode) : null;
  if (couponCode && !coupon) return res.status(400).json({ message: 'That promo code is not valid.' });

  // A token can outlive its account.
  const customer = await User.findById(req.userId);
  if (!customer) return res.status(401).json({ message: 'Your account no longer exists. Please sign in again.' });

  // The browser retried after losing the first answer: return that order.
  const requestId = readRequestId(req.body?.requestId);
  const findRepeat = () => (requestId ? Order.findOne({ user: customer.id, requestId }) : null);
  const repeated = await findRepeat();
  if (repeated) return res.json({ order: repeated.toPublic() });

  // Prices always come from the database, never from the request.
  const dishes = await Dish.find({ slug: { $in: [...quantities.keys()] }, available: true });
  if (dishes.length !== quantities.size) {
    return res.status(409).json({ message: 'Some dishes in your cart are no longer available. Please check your cart.' });
  }

  // Keep the order the customer added them in.
  const bySlug = new Map(dishes.map((dish) => [dish.slug, dish]));
  const items = [...quantities].map(([slug, quantity]) => {
    const { name, restaurant, price } = bySlug.get(slug);
    return { dish: slug, name, restaurant, price, quantity };
  });
  const totals = calculateTotals(items, coupon);

  // Order numbers are short and random; retry in the rare case one is already taken.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const order = await Order.create({
        orderNumber: newOrderNumber(),
        user: customer.id,
        requestId,
        items,
        currency: PRICING.currency,
        coupon: coupon?.code,
        ...totals,
        delivery,
        statusHistory: [{ status: 'placed', at: new Date() }],
        eta: ESTIMATED_DELIVERY,
      });
      // The order is placed at this point, so a failure here must not report an error.
      await User.updateOne({ _id: customer.id }, { lastDelivery: { address: delivery.address, phone: delivery.phone } })
        .catch((error) => console.error(`Could not save the delivery details: ${error.message}`));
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

// GET /api/orders  ->  { orders }   (the signed-in customer's latest orders)
router.get('/', async (req, res) => {
  const orders = await Order.find({ user: req.userId }).sort({ createdAt: -1 }).limit(20);
  res.json({ orders: orders.map((order) => order.toPublic()) });
});

// POST /api/orders/:id/cancel  ->  { order }   (only until the kitchen starts)
router.post('/:id/cancel', async (req, res) => {
  const notFound = () => res.status(404).json({ message: 'We could not find that order.' });
  if (!mongoose.isValidObjectId(req.params.id)) return notFound();

  // One atomic step, so it cannot race with staff starting the order.
  const order = await Order.findOneAndUpdate(
    { _id: req.params.id, user: req.userId, status: 'placed' },
    { $set: { status: 'cancelled' }, $push: { statusHistory: { status: 'cancelled', at: new Date() } } },
    { returnDocument: 'after' },
  );
  if (order) return res.json({ order: order.toPublic() });

  const exists = await Order.exists({ _id: req.params.id, user: req.userId });
  if (!exists) return notFound();
  return res.status(409).json({ message: 'This order can no longer be cancelled.' });
});

module.exports = router;
