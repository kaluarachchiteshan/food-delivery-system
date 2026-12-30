const Dish = require('../models/Dish')
const Review = require('../models/Review')
const { text } = require('./orderInput')

const MAX_COMMENT = 400

// Checks the ratings a customer sends for an order. dishIds: what was in it.
const readReviews = (reviews, dishIds) => {
  if (!Array.isArray(reviews) || !reviews.length) return { error: 'Please rate at least one dish.' }
  const value = new Map()
  for (const review of reviews) {
    const dish = text(review?.dishId)
    const comment = text(review?.comment)
    if (!dishIds.includes(dish)) return { error: 'You can only rate dishes from this order.' }
    if (!Number.isInteger(review.rating) || review.rating < 1 || review.rating > 5) {
      return { error: 'Please give each dish between 1 and 5 stars.' }
    }
    if (comment.length > MAX_COMMENT) return { error: `Please keep comments under ${MAX_COMMENT} characters.` }
    value.set(dish, { dish, rating: review.rating, comment })
  }
  return { value: [...value.values()] }
}

// Counted again from the reviews each time, so the totals cannot drift.
const refreshTotals = async (dishIds) => {
  const totals = await Review.aggregate([
    { $match: { dish: { $in: dishIds } } },
    { $group: { _id: '$dish', count: { $sum: 1 }, total: { $sum: '$rating' } } },
  ])
  if (!totals.length) return
  await Dish.bulkWrite(totals.map(({ _id, count, total }) => ({
    updateOne: { filter: { slug: _id }, update: { $set: { reviewCount: count, reviewTotal: total } } },
  })))
}

module.exports = { readReviews, refreshTotals }
