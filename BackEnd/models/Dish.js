const mongoose = require('mongoose');

// How many "average" votes the kitchen's own rating counts for. It keeps one
// early review from swinging a dish between 1 and 5 stars.
const RATING_WEIGHT = 10;

const dishSchema = new mongoose.Schema({
  slug: { type: String, required: true, unique: true, trim: true },
  name: { type: String, required: true, trim: true },
  restaurant: { type: String, required: true, trim: true },
  // The registered shop that sells it; empty for the kitchens in data/menu.js.
  shop: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', index: true },
  category: { type: String, required: true, trim: true },
  price: { type: Number, required: true, min: 0 },
  rating: { type: Number, min: 0, max: 5 },
  time: String,
  tag: String,
  // An Unsplash photo id, or "upload/<id>" for a photo in models/Photo.js.
  image: String,
  description: String,
  sortOrder: { type: Number, default: 0 },
  available: { type: Boolean, default: true },
  // What staff changed. Kept apart from the fields above, because those are
  // written again from data/menu.js on every start (see lib/seed.js).
  overrides: {
    name: String,
    description: String,
    price: { type: Number, min: 0 },
  },
  // Totals of the customer reviews of this dish (see models/Review.js).
  reviewCount: { type: Number, default: 0, min: 0 },
  reviewTotal: { type: Number, default: 0, min: 0 },
}, { timestamps: true });

dishSchema.index({ available: 1, sortOrder: 1, name: 1 });

// The name, description and price that count right now.
dishSchema.methods.current = function current() {
  return {
    name: this.overrides?.name ?? this.name,
    description: this.overrides?.description ?? this.description,
    price: this.overrides?.price ?? this.price,
  };
};

// The shape the frontend receives: the slug is the public id.
dishSchema.methods.toPublic = function toPublic() {
  // A dish the kitchen has not rated is new until its first review.
  const weight = this.rating == null ? 0 : RATING_WEIGHT;
  const votes = weight + this.reviewCount;
  const rating = votes ? ((this.rating ?? 0) * weight + this.reviewTotal) / votes : null;
  return {
    id: this.slug,
    ...this.current(),
    restaurant: this.restaurant,
    category: this.category,
    rating: rating === null ? null : Math.round(rating * 10) / 10,
    reviewCount: this.reviewCount,
    time: this.time,
    tag: this.tag,
    image: this.image,
  };
};

module.exports = mongoose.model('Dish', dishSchema);
