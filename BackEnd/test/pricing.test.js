const test = require('node:test')
const assert = require('node:assert/strict')
const { calculateTotals, findCoupon, PRICING } = require('../lib/pricing')

test('charges delivery below the free delivery threshold', () => {
  const totals = calculateTotals([{ price: 14.5, quantity: 1 }], null)
  assert.deepEqual(totals, { subtotal: 14.5, deliveryFee: PRICING.deliveryFee, tax: 1.16, discount: 0, total: 18.65 })
})

test('delivery is free at the threshold and the coupon takes 10% off the subtotal', () => {
  const totals = calculateTotals([{ price: 17.5, quantity: 2 }], findCoupon('crave10'))
  assert.deepEqual(totals, { subtotal: 35, deliveryFee: 0, tax: 2.8, discount: 3.5, total: 34.3 })
})

test('an empty bag costs nothing', () => {
  assert.equal(calculateTotals([], null).total, 0)
})

test('only known promo codes are accepted', () => {
  assert.deepEqual(findCoupon(' Crave10 '), { code: 'CRAVE10', percentOff: 10 })
  assert.equal(findCoupon('FREEFOOD'), null)
  assert.equal(findCoupon(''), null)
})
