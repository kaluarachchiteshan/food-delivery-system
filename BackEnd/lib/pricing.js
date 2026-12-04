// Order pricing. The server is the source of truth: the frontend shows an
// estimate with the same numbers (sent by GET /api/menu), and the order total
// is always recalculated here from database prices.
const PRICING = {
  currency: 'USD',
  freeDeliveryAt: 35,
  deliveryFee: 2.99,
  taxRate: 0.08,
}

// Promo codes and their discount on the subtotal.
const COUPONS = {
  CRAVE10: 0.1,
}

const roundCents = (value) => Math.round(value * 100) / 100

const findCoupon = (code) => {
  const normalized = String(code ?? '').trim().toUpperCase()
  return normalized && COUPONS[normalized] !== undefined
    ? { code: normalized, percentOff: COUPONS[normalized] * 100 }
    : null
}

// lines: [{ price, quantity }]
const calculateTotals = (lines, coupon) => {
  const subtotal = roundCents(lines.reduce((sum, line) => sum + line.price * line.quantity, 0))
  const deliveryFee = subtotal === 0 || subtotal >= PRICING.freeDeliveryAt ? 0 : PRICING.deliveryFee
  const tax = roundCents(subtotal * PRICING.taxRate)
  const discount = coupon ? roundCents(subtotal * (coupon.percentOff / 100)) : 0
  const total = roundCents(subtotal + deliveryFee + tax - discount)
  return { subtotal, deliveryFee, tax, discount, total }
}

module.exports = { PRICING, findCoupon, calculateTotals, roundCents }
