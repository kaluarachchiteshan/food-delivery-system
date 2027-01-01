const mongoose = require('mongoose');
const router = require('express').Router();
const Dish = require('../models/Dish');
const Photo = require('../models/Photo');
const Review = require('../models/Review');
const { onSale } = require('../lib/shops');
const { PRICING, findCoupon } = require('../lib/pricing');

// GET /api/menu  ->  { dishes, pricing }
router.get('/menu', async (req, res) => {
  const dishes = await Dish.find(await onSale()).sort({ sortOrder: 1, name: 1 });
  res.json({ dishes: dishes.map((dish) => dish.toPublic()), pricing: PRICING });
});

// GET /api/dishes/:slug/reviews  ->  { reviews }   (the latest ones)
router.get('/dishes/:slug/reviews', async (req, res) => {
  const reviews = await Review.find({ dish: req.params.slug }).sort({ createdAt: -1 }).limit(20);
  res.json({ reviews: reviews.map((review) => review.toPublic()) });
});

// GET /api/photos/:id  ->  the image   (a photo never changes, so browsers keep it)
router.get('/photos/:id', async (req, res) => {
  const photo = mongoose.isValidObjectId(req.params.id) && await Photo.findById(req.params.id);
  if (!photo) return res.status(404).json({ message: 'Photo not found.' });
  return res.set('Cache-Control', 'public, max-age=31536000, immutable').type(photo.type).send(photo.data);
});

// GET /api/coupons/:code  ->  { code, percentOff }   (404 when the code is not valid)
router.get('/coupons/:code', (req, res) => {
  const coupon = findCoupon(req.params.code);
  if (!coupon) return res.status(404).json({ message: 'That promo code is not valid.' });
  return res.json(coupon);
});

module.exports = router;
