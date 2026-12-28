// Runs the real API against a MongoDB. Skipped unless TEST_MONGO_URI is set, so
// `npm test` needs no database. The database it names is DELETED: never use a real one.
//   TEST_MONGO_URI=mongodb://localhost:27017/crave-test npm test
const test = require('node:test')
const assert = require('node:assert/strict')

const uri = process.env.TEST_MONGO_URI

test('API with a database', { skip: uri ? false : 'TEST_MONGO_URI is not set' }, async (t) => {
  const mongoose = require('mongoose')
  const app = require('../app')
  const Dish = require('../models/Dish')
  const Order = require('../models/Order')
  const User = require('../models/User')
  const { seedMenu } = require('../lib/seed')

  await mongoose.connect(uri)
  assert.match(mongoose.connection.name, /test/, 'the test database name must contain "test"')
  await mongoose.connection.dropDatabase()
  await Promise.all([User.syncIndexes(), Dish.syncIndexes(), Order.syncIndexes()])
  await seedMenu()
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => { server.once('listening', resolve) })
  t.after(async () => {
    server.close()
    await mongoose.connection.dropDatabase()
    await mongoose.disconnect()
  })

  const call = async (method, path, { token, body } = {}) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
    })
    return { status: response.status, ...(await response.json()) }
  }
  const signUp = (email) => call('POST', '/api/auth/register', { body: { name: 'Nimal Perera', email, password: 'secret1' } })
  const delivery = { name: 'Nimal', address: '12 Galle Road, Colombo', phone: '077 123 4567' }
  const orderBody = (extra) => ({ items: [{ dishId: 'wood-fired-classic', quantity: 1 }, { dishId: 'double-smash', quantity: 2 }], delivery, ...extra })

  const customer = (await signUp('nimal@example.com')).token
  const other = (await signUp('other@example.com')).token
  const staff = (await signUp('staff@example.com')).token
  await User.updateOne({ email: 'staff@example.com' }, { role: 'staff' })

  await t.test('accounts', async () => {
    assert.equal((await signUp('NIMAL@example.com')).status, 409)
    const login = await call('POST', '/api/auth/login', { body: { email: 'Nimal@Example.com', password: 'secret1' } })
    assert.equal(login.status, 200)
    assert.equal(login.user.role, 'customer')
    assert.equal(login.user.password, undefined)
    assert.equal((await call('POST', '/api/auth/login', { body: { email: { $ne: '' }, password: 'secret1' } })).status, 400)
    assert.equal((await call('GET', '/api/auth/me')).status, 401)
    const sneaky = await call('POST', '/api/auth/register', { body: { name: 'X', email: 'x@example.com', password: 'secret1', role: 'staff' } })
    assert.equal(sneaky.user.role, 'customer')
  })

  await t.test('sign-in attempts are limited per account', async () => {
    const attempt = () => call('POST', '/api/auth/login', { body: { email: 'target@example.com', password: 'wrong-one' } })
    for (let i = 0; i < 10; i += 1) assert.equal((await attempt()).status, 401)
    assert.equal((await attempt()).status, 429)
    assert.equal((await call('POST', '/api/auth/login', { body: { email: 'other@example.com', password: 'secret1' } })).status, 200)
  })

  await t.test('orders are priced by the server and remember the address', async () => {
    const { status, order } = await call('POST', '/api/orders', { token: customer, body: orderBody({ coupon: 'crave10', total: 1 }) })
    assert.equal(status, 201)
    assert.deepEqual(order.items.map((item) => item.dish), ['wood-fired-classic', 'double-smash'])
    assert.deepEqual([order.subtotal, order.deliveryFee, order.tax, order.discount, order.total], [14100, 0, 1128, 1410, 13818])
    const { user } = await call('GET', '/api/auth/me', { token: customer })
    assert.deepEqual(user.lastDelivery, { address: delivery.address, phone: delivery.phone })
    assert.equal((await call('POST', '/api/orders', { body: orderBody() })).status, 401)
    assert.equal((await call('GET', '/api/orders', { token: other })).orders.length, 0)
  })

  await t.test('the same checkout sent twice makes one order', async () => {
    const body = orderBody({ requestId: 'checkout-0001' })
    const results = await Promise.all([1, 2, 3].map(() => call('POST', '/api/orders', { token: customer, body })))
    assert.equal(new Set(results.map((result) => result.order.id)).size, 1)
    // The id belongs to one customer: it must not reveal their order to someone else.
    const theirs = await call('POST', '/api/orders', { token: other, body })
    assert.equal(theirs.status, 201)
    assert.notEqual(theirs.order.id, results[0].order.id)
  })

  await t.test('customers can cancel only their own new orders', async () => {
    const { order } = await call('POST', '/api/orders', { token: customer, body: orderBody() })
    const cancel = (token) => call('POST', `/api/orders/${order.id}/cancel`, { token })
    assert.equal((await cancel(other)).status, 404)
    assert.equal((await cancel(customer)).order.status, 'cancelled')
    assert.equal((await cancel(customer)).status, 409)
    assert.equal((await call('POST', '/api/orders/nonsense/cancel', { token: customer })).status, 404)
  })

  await t.test('staff move orders forward, customers cannot', async () => {
    const { order } = await call('POST', '/api/orders', { token: customer, body: orderBody() })
    const move = (token, status) => call('PATCH', `/api/staff/orders/${order.id}`, { token, body: { status } })
    assert.equal((await call('GET', '/api/staff/orders')).status, 401)
    assert.equal((await call('GET', '/api/staff/orders', { token: customer })).status, 403)
    assert.equal((await move(customer, 'preparing')).status, 403)
    assert.equal((await move(staff, 'delivered')).status, 409)
    assert.equal((await move(staff, 'nonsense')).status, 400)
    for (const status of ['preparing', 'on_the_way', 'delivered']) assert.equal((await move(staff, status)).order.status, status)
    const { orders } = await call('GET', '/api/orders', { token: customer })
    const seen = orders.find((item) => item.id === order.id)
    assert.deepEqual(seen.statusHistory.map((step) => step.status), ['placed', 'preparing', 'on_the_way', 'delivered'])
    assert.equal((await call('POST', `/api/orders/${order.id}/cancel`, { token: customer })).status, 409)
    const lists = await call('GET', '/api/staff/orders', { token: staff })
    assert.ok(lists.recent.some((item) => item.id === order.id))
    assert.ok(!lists.active.some((item) => item.id === order.id))
  })

  await t.test('sold-out dishes leave the menu, stay out after a restart and cannot be ordered', async () => {
    const set = (available) => call('PATCH', '/api/staff/dishes/double-smash', { token: staff, body: { available } })
    assert.equal((await set(false)).dish.available, false)
    await seedMenu()
    const { dishes } = await call('GET', '/api/menu')
    assert.ok(!dishes.some((dish) => dish.id === 'double-smash'))
    assert.equal((await call('POST', '/api/orders', { token: customer, body: orderBody() })).status, 409)
    assert.equal((await set(true)).dish.available, true)
    assert.equal((await call('GET', '/api/menu')).dishes.length, 8)
  })

  await t.test('orders from before rupee prices still show the amount the customer saw', async () => {
    const user = await User.findOne({ email: 'other@example.com' })
    await Order.collection.insertOne({
      orderNumber: '000001', user: user._id, items: [{ dish: 'double-smash', name: 'The double smash', price: 14.5, quantity: 1 }],
      subtotal: 14.5, deliveryFee: 2.99, tax: 1.16, discount: 0, total: 18.65, delivery, status: 'placed', createdAt: new Date(0), updatedAt: new Date(0),
    })
    const { orders } = await call('GET', '/api/orders', { token: other })
    const old = orders.find((order) => order.orderNumber === '000001')
    assert.equal(old.total, 5595)
    assert.equal(old.items[0].price, 4350)
  })
})
