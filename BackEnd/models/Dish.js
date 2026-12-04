const mongoose = require('mongoose');

const dishSchema = new mongoose.Schema({
  slug: { type: String, required: true, unique: true, trim: true },
  name: { type: String, required: true, trim: true },
  restaurant: { type: String, required: true, trim: true },
  category: { type: String, required: true, trim: true },
  price: { type: Number, required: true, min: 0 },
  rating: { type: Number, min: 0, max: 5 },
  time: String,
  tag: String,
  image: String,
  description: String,
  sortOrder: { type: Number, default: 0 },
  available: { type: Boolean, default: true },
}, { timestamps: true });

// The shape the frontend receives: the slug is the public id.
dishSchema.methods.toPublic = function toPublic() {
  return {
    id: this.slug,
    name: this.name,
    restaurant: this.restaurant,
    category: this.category,
    price: this.price,
    rating: this.rating,
    time: this.time,
    tag: this.tag,
    image: this.image,
    description: this.description,
  };
};

module.exports = mongoose.model('Dish', dishSchema);
