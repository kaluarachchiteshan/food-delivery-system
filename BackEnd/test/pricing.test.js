const test = require('node:test')
const assert = require('node:assert/strict')
const { calculateTotals, findCoupon, toRupees, PRICING } = require('../lib/pricing')

test('charges delivery below the free delivery threshold', () => {
  const totals = calculateTotals([{ price: 4350, quantity: 1 }], null)
  assert.deepEqual(totals, { subtotal: 4350, deliveryFee: PRICING.deliveryFee, tax: 348, discount: 0, total: 5595 })
})

test('delivery is free at the threshold and the coupon takes 10% off the subtotal', () => {
  const totals = calculateTotals([{ price: 5250, quantity: 2 }], findCoupon('crave10'))
  assert.deepEqual(totals, { subtotal: 10500, deliveryFee: 0, tax: 840, discount: 1050, total: 10290 })
})

test('an empty cart costs nothing', () => {
  assert.equal(calculateTotals([], null).total, 0)
})

test('only known promo codes are accepted', () => {
  assert.deepEqual(findCoupon(' Crave10 '), { code: 'CRAVE10', percentOff: 10 })
  for (const code of ['FREEFOOD', '', undefined, 'constructor', '__proto__']) assert.equal(findCoupon(code), null)
})

test('orders stored in dollars are shown in rupees, rupee orders are unchanged', () => {
  assert.equal(toRupees(18.65, undefined), 5595)
  assert.equal(toRupees(5595, 'LKR'), 5595)
})
