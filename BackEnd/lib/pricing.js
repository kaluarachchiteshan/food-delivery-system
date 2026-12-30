// Order pricing, in Sri Lankan rupees. The server is the source of truth: the
// frontend shows an estimate with the same numbers (sent by GET /api/menu), and
// the order total is always recalculated here from database prices.
const PRICING = {
  currency: 'LKR',
  freeDeliveryAt: 10500,
  deliveryFee: 897,
  taxRate: 0.08,
}

// Orders placed before prices moved to rupees were stored in US dollars, without
// a currency. They were always shown to customers at this rate.
const LEGACY_LKR_PER_USD = 300

// Promo codes and their discount on the subtotal.
const COUPONS = {
  CRAVE10: 0.1,
}

const roundCents = (value) => Math.round(value * 100) / 100

const findCoupon = (code) => {
  const normalized = String(code ?? '').trim().toUpperCase()
  return Object.hasOwn(COUPONS, normalized)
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

// Converts an amount from a stored order to rupees.
const toRupees = (amount, currency) => (
  currency === PRICING.currency ? amount : roundCents(amount * LEGACY_LKR_PER_USD)
)

module.exports = { PRICING, findCoupon, calculateTotals, toRupees, roundCents, LEGACY_LKR_PER_USD }
