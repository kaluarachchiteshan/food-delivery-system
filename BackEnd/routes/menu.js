const router = require('express').Router();
const Dish = require('../models/Dish');
const { PRICING, findCoupon } = require('../lib/pricing');

// GET /api/menu  ->  { dishes, pricing }
router.get('/menu', async (req, res) => {
  const dishes = await Dish.find({ available: true }).sort({ sortOrder: 1, name: 1 });
  res.json({ dishes: dishes.map((dish) => dish.toPublic()), pricing: PRICING });
});

// GET /api/coupons/:code  ->  { code, percentOff }   (404 when the code is not valid)
router.get('/coupons/:code', (req, res) => {
  const coupon = findCoupon(req.params.code);
  if (!coupon) return res.status(404).json({ message: 'That promo code is not valid.' });
  return res.json(coupon);
});

module.exports = router;
