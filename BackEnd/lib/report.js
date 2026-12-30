const Order = require('../models/Order')
const { timeZone } = require('./config')
const { LEGACY_LKR_PER_USD, PRICING } = require('./pricing')

const DAY_MS = 24 * 60 * 60 * 1000
// "2026-12-30" in the restaurant's time zone.
const dayName = (date) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(date)

// Sales per day, best sellers and delivery speed. Cancelled orders count for nothing
// except in `cancelled`.
const buildReport = async (days, now = new Date()) => {
  const names = Array.from({ length: days }, (_, index) => dayName(new Date(now.getTime() - (days - 1 - index) * DAY_MS)))
  // Old orders without a currency are in dollars (see lib/pricing.js).
  const inRupees = (field) => ({
    $multiply: [field, { $cond: [{ $eq: ['$currency', PRICING.currency] }, 1, LEGACY_LKR_PER_USD] }],
  })
  const timeOf = (status) => ({
    $first: { $map: { input: { $filter: { input: '$statusHistory', cond: { $eq: ['$$this.status', status] } } }, in: '$$this.at' } },
  })
  const sold = { $match: { status: { $ne: 'cancelled' } } }

  const [result] = await Order.aggregate([
    // One day extra for the time zone; the exact day is matched right after.
    { $match: { createdAt: { $gte: new Date(now.getTime() - (days + 1) * DAY_MS) } } },
    { $set: { day: { $dateToString: { date: '$createdAt', format: '%Y-%m-%d', timezone: timeZone } } } },
    { $match: { day: { $in: names } } },
    { $facet: {
      days: [sold, { $group: { _id: '$day', orders: { $sum: 1 }, revenue: { $sum: inRupees('$total') } } }],
      topDishes: [
        sold,
        { $unwind: '$items' },
        { $group: {
          _id: '$items.dish',
          name: { $last: '$items.name' },
          quantity: { $sum: '$items.quantity' },
          revenue: { $sum: { $multiply: [inRupees('$items.price'), '$items.quantity'] } },
        } },
        { $sort: { quantity: -1, revenue: -1 } },
        { $limit: 5 },
      ],
      cancelled: [{ $match: { status: 'cancelled' } }, { $count: 'orders' }],
      delivery: [
        { $match: { status: 'delivered' } },
        { $group: { _id: null, ms: { $avg: { $subtract: [timeOf('delivered'), timeOf('placed')] } } } },
      ],
    } },
  ])

  const byDay = new Map(result.days.map((day) => [day._id, day]))
  const perDay = names.map((date) => ({
    date,
    orders: byDay.get(date)?.orders ?? 0,
    revenue: Math.round(byDay.get(date)?.revenue ?? 0),
  }))
  const orders = perDay.reduce((sum, day) => sum + day.orders, 0)
  const revenue = perDay.reduce((sum, day) => sum + day.revenue, 0)
  const deliveryMs = result.delivery[0]?.ms
  return {
    days: perDay,
    orders,
    revenue,
    averageOrder: orders ? Math.round(revenue / orders) : 0,
    cancelled: result.cancelled[0]?.orders ?? 0,
    deliveryMinutes: deliveryMs == null ? null : Math.round(deliveryMs / 60000),
    topDishes: result.topDishes.map(({ _id, ...dish }) => ({ id: _id, ...dish, revenue: Math.round(dish.revenue) })),
  }
}

module.exports = { buildReport }
