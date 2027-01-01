const test = require('node:test')
const assert = require('node:assert/strict')
const { CATEGORIES, TIMES, readShop, readNewDish, readDishChanges, imageType } = require('../lib/shopInput')
const menu = require('../data/menu')

const contact = { address: '5 Temple Road, Kandy', phone: '081 222 3344' }
const dish = { name: 'Chicken kottu', description: 'With gravy', price: 950, category: 'Comfort food', time: '20–30 min' }

test('a shop needs a usable name, address and phone number', () => {
  assert.equal(readShop({ name: "  Amma's   Kitchen ", ...contact }).value.nameKey, 'amma-s-kitchen')
  assert.equal(readShop({ name: 'අම්මාගේ කෑම', ...contact }).error, undefined)
  for (const name of ['', 'A', '!!!', 'x'.repeat(61), { $ne: '' }]) assert.ok(readShop({ name, ...contact }).error)
  assert.ok(readShop({ name: 'Amma', address: 'x', phone: contact.phone }).error)
  assert.ok(readShop(undefined).error)
})

test('a new dish needs every field, a change only the ones it has', () => {
  assert.deepEqual(readNewDish({ ...dish, shop: 'other', rating: 5 }).value, dish)
  for (const wrong of [{ price: '950' }, { price: 0 }, { price: 1.5 }, { category: 'Shoes' }, { time: 'now' }, { name: ' ' }]) {
    assert.ok(readNewDish({ ...dish, ...wrong }).error, JSON.stringify(wrong))
    assert.ok(readDishChanges(wrong).error, JSON.stringify(wrong))
  }
  assert.deepEqual(readDishChanges({ available: false }).value, { available: false })
  assert.ok(readDishChanges({}).error)
  assert.ok(readDishChanges({ available: 'no' }).error)
})

test('our own menu only uses categories that shops can choose', () => {
  for (const { category } of menu) assert.ok(CATEGORIES.includes(category), category)
  assert.ok(TIMES.length)
})

test('photos are recognised by their content', () => {
  const pad = Buffer.alloc(12)
  assert.equal(imageType(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), pad])), 'image/jpeg')
  assert.equal(imageType(Buffer.from('RIFF1234WEBPVP8 ', 'latin1')), 'image/webp')
  assert.equal(imageType(Buffer.from('<svg onload="alert(1)"></svg>')), null)
  assert.equal(imageType({}), null)
})
