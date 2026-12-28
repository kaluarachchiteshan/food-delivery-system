const test = require('node:test')
const assert = require('node:assert/strict')
const { readItems, readDelivery, readRequestId, MAX_QUANTITY } = require('../lib/orderInput')
const { ACTIVE_STATUSES, statusesBefore } = require('../lib/orderStatus')
const menu = require('../data/menu')

test('repeated dishes are merged', () => {
  const { quantities } = readItems([{ dishId: 'a', quantity: 2 }, { dishId: 'b', quantity: 1 }, { dishId: 'a', quantity: 3 }])
  assert.deepEqual([...quantities], [['a', 5], ['b', 1]])
})

test('the quantity limit also applies to repeated dishes', () => {
  assert.ok(readItems([{ dishId: 'a', quantity: MAX_QUANTITY }, { dishId: 'a', quantity: 1 }]).error)
})

test('bad items are rejected', () => {
  for (const items of [undefined, [], [null], [{ dishId: 'a' }], [{ dishId: 'a', quantity: 0 }],
    [{ dishId: 'a', quantity: 1.5 }], [{ dishId: 'a', quantity: '2' }], [{ dishId: { $ne: '' }, quantity: 1 }]]) {
    assert.ok(readItems(items).error, JSON.stringify(items))
  }
})

test('delivery details are trimmed and checked', () => {
  const good = { name: ' Nimal ', address: '12 Galle Road, Colombo', phone: '077 123 4567' }
  assert.equal(readDelivery(good).value.name, 'Nimal')
  assert.ok(readDelivery({ ...good, phone: '-------' }).error)
  assert.ok(readDelivery({ ...good, address: 'x' }).error)
  assert.ok(readDelivery({ ...good, note: 'x'.repeat(301) }).error)
  assert.ok(readDelivery(undefined).error)
})

test('request ids are plain and optional', () => {
  assert.equal(readRequestId('3f2c1a90-0000-4000-8000-000000000000'), '3f2c1a90-0000-4000-8000-000000000000')
  assert.equal(readRequestId({ $ne: null }), undefined)
  assert.equal(readRequestId(undefined), undefined)
})

test('orders move forward one step at a time', () => {
  assert.deepEqual(statusesBefore('preparing'), ['placed'])
  assert.deepEqual(statusesBefore('delivered'), ['on_the_way'])
  assert.deepEqual(statusesBefore('cancelled'), ['placed', 'preparing'])
  assert.deepEqual(statusesBefore('placed'), [])
  assert.deepEqual(statusesBefore('constructor'), [])
  assert.deepEqual(ACTIVE_STATUSES, ['placed', 'preparing', 'on_the_way'])
})

test('every dish on the menu is complete and has its own slug', () => {
  assert.equal(new Set(menu.map((dish) => dish.slug)).size, menu.length)
  for (const dish of menu) {
    for (const field of ['slug', 'name', 'restaurant', 'category', 'image', 'description']) assert.ok(dish[field], `${dish.slug} ${field}`)
    assert.ok(dish.price > 0)
  }
})
