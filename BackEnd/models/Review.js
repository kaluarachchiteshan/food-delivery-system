const mongoose = require('mongoose');

// A customer's rating of one dish from one delivered order.
const reviewSchema = new mongoose.Schema({
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  dish: { type: String, required: true },
  // First name only; shown with the review.
  author: { type: String, required: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, maxlength: 400 },
}, { timestamps: true });

reviewSchema.index({ order: 1, dish: 1 }, { unique: true });
reviewSchema.index({ dish: 1, createdAt: -1 });

reviewSchema.methods.toPublic = function toPublic() {
  return { id: this.id, author: this.author, rating: this.rating, comment: this.comment, createdAt: this.createdAt };
};

module.exports = mongoose.model('Review', reviewSchema);
