const crypto = require('crypto');
const router = require('express').Router();
const Dish = require('../models/Dish');
const Order = require('../models/Order');
const { requireAuth } = require('../middleware/auth');
const { calculateTotals, findCoupon } = require('../lib/pricing');

const MAX_LINES = 30;
const MAX_QUANTITY = 20;
const ESTIMATED_DELIVERY = '25–35 minutes';
const PHONE_PATTERN = /^[0-9+()\-\s]{7,25}$/;

const text = (value) => (typeof value === 'string' ? value.trim() : '');

// Merges repeated dishes and rejects anything that is not a whole quantity.
const readItems = (items) => {
  if (!Array.isArray(items) || items.length === 0) return { error: 'Your bag is empty.' };
  if (items.length > MAX_LINES) return { error: 'That is too many different dishes for one order.' };
  const quantities = new Map();
  for (const item of items) {
    const dishId = text(item?.dishId);
    const quantity = item?.quantity;
    if (!dishId || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
      return { error: `Each dish needs a quantity between 1 and ${MAX_QUANTITY}.` };
    }
    quantities.set(dishId, (quantities.get(dishId) || 0) + quantity);
  }
  return { quantities };
};

const readDelivery = (delivery) => {
  const value = {
    name: text(delivery?.name),
    address: text(delivery?.address),
    phone: text(delivery?.phone),
    note: text(delivery?.note),
  };
  if (!value.name || value.name.length > 80) return { error: 'Please enter the name for the delivery.' };
  if (value.address.length < 5 || value.address.length > 200) return { error: 'Please enter a full delivery address.' };
  if (!PHONE_PATTERN.test(value.phone)) return { error: 'Please enter a valid phone number.' };
  if (value.note.length > 300) return { error: 'Please keep the delivery note under 300 characters.' };
  return { value };
};

const newOrderNumber = () => String(crypto.randomInt(100000, 1000000));

router.use(requireAuth);

// POST /api/orders  { items: [{ dishId, quantity }], coupon?, delivery: { name, address, phone, note? } }
router.post('/', async (req, res) => {
  const { quantities, error: itemsError } = readItems(req.body?.items);
  if (itemsError) return res.status(400).json({ message: itemsError });

  const { value: delivery, error: deliveryError } = readDelivery(req.body?.delivery);
  if (deliveryError) return res.status(400).json({ message: deliveryError });

  const couponCode = text(req.body?.coupon);
  const coupon = couponCode ? findCoupon(couponCode) : null;
  if (couponCode && !coupon) return res.status(400).json({ message: 'That promo code is not valid.' });

  // Prices always come from the database, never from the request.
  const dishes = await Dish.find({ slug: { $in: [...quantities.keys()] }, available: true });
  if (dishes.length !== quantities.size) {
    return res.status(400).json({ message: 'Some dishes in your bag are no longer available. Please refresh the menu.' });
  }

  const items = dishes.map((dish) => ({
    dish: dish.slug,
    name: dish.name,
    restaurant: dish.restaurant,
    price: dish.price,
    quantity: quantities.get(dish.slug),
  }));
  const totals = calculateTotals(items, coupon);

  // Order numbers are short and random; retry in the rare case one is already taken.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const order = await Order.create({
        orderNumber: newOrderNumber(),
        user: req.userId,
        items,
        coupon: coupon?.code,
        ...totals,
        delivery,
        eta: ESTIMATED_DELIVERY,
      });
      return res.status(201).json({ order: order.toPublic() });
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?.orderNumber) throw error;
    }
  }
  throw new Error('Could not allocate an order number');
});

// GET /api/orders  ->  { orders }   (the signed-in customer's latest orders)
router.get('/', async (req, res) => {
  const orders = await Order.find({ user: req.userId }).sort({ createdAt: -1 }).limit(20);
  res.json({ orders: orders.map((order) => order.toPublic()) });
});

module.exports = router;
