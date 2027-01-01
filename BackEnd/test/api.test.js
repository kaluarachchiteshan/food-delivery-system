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
  const Shop = require('../models/Shop')
  const Photo = require('../models/Photo')
  const Review = require('../models/Review')
  const menu = require('../data/menu')
  const { seedMenu } = require('../lib/seed')

  await mongoose.connect(uri)
  assert.match(mongoose.connection.name, /test/, 'the test database name must contain "test"')
  await mongoose.connection.dropDatabase()
  await Promise.all([User.syncIndexes(), Dish.syncIndexes(), Order.syncIndexes(), Review.syncIndexes(), Shop.syncIndexes(), Photo.syncIndexes()])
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
  const signUp = (email) => call('POST', '/api/auth/register', { body: { name: 'Nimal Perera', email, password: 'secret-12' } })
  const delivery = { name: 'Nimal', address: '12 Galle Road, Colombo', phone: '077 123 4567' }
  const orderBody = (extra) => ({ items: [{ dishId: 'wood-fired-classic', quantity: 1 }, { dishId: 'double-smash', quantity: 2 }], delivery, ...extra })

  const customer = (await signUp('nimal@example.com')).token
  const other = (await signUp('other@example.com')).token
  const staff = (await signUp('staff@example.com')).token
  await User.updateOne({ email: 'staff@example.com' }, { role: 'staff' })

  await t.test('accounts', async () => {
    assert.equal((await signUp('NIMAL@example.com')).status, 409)
    const login = await call('POST', '/api/auth/login', { body: { email: 'Nimal@Example.com', password: 'secret-12' } })
    assert.equal(login.status, 200)
    assert.equal(login.user.role, 'customer')
    assert.equal(login.user.password, undefined)
    assert.equal((await call('POST', '/api/auth/login', { body: { email: { $ne: '' }, password: 'secret-12' } })).status, 400)
    assert.equal((await call('GET', '/api/auth/me')).status, 401)
    const sneaky = await call('POST', '/api/auth/register', { body: { name: 'X', email: 'x@example.com', password: 'secret-12', role: 'staff' } })
    assert.equal(sneaky.user.role, 'customer')
  })

  await t.test('sign-in attempts are limited per account', async () => {
    const attempt = () => call('POST', '/api/auth/login', { body: { email: 'target@example.com', password: 'wrong-one' } })
    for (let i = 0; i < 10; i += 1) assert.equal((await attempt()).status, 401)
    assert.equal((await attempt()).status, 429)
    assert.equal((await call('POST', '/api/auth/login', { body: { email: 'other@example.com', password: 'secret-12' } })).status, 200)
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
    assert.equal((await call('GET', '/api/menu')).dishes.length, menu.length)
  })

  const deliver = async (token, extra) => {
    const { order } = await call('POST', '/api/orders', { token, body: orderBody(extra) })
    for (const status of ['preparing', 'on_the_way', 'delivered']) {
      await call('PATCH', `/api/staff/orders/${order.id}`, { token: staff, body: { status } })
    }
    return order
  }

  await t.test('only delivered orders can be rated, once, and the rating counts', async () => {
    const waiting = (await call('POST', '/api/orders', { token: customer, body: orderBody() })).order
    const rate = (token, id, reviews) => call('POST', `/api/orders/${id}/reviews`, { token, body: { reviews } })
    const five = [{ dishId: 'double-smash', rating: 5, comment: 'Perfect' }]
    assert.equal((await rate(customer, waiting.id, five)).status, 409)

    const order = await deliver(customer)
    assert.equal((await rate(other, order.id, five)).status, 404)
    assert.equal((await rate(customer, order.id, [{ dishId: 'rosemary-four-cheese', rating: 5 }])).status, 400)
    assert.equal((await rate(customer, order.id, [{ dishId: 'double-smash', rating: 6 }])).status, 400)
    const rated = await rate(customer, order.id, five)
    assert.equal(rated.status, 201)
    assert.equal(rated.order.canReview, false)
    assert.equal((await rate(customer, order.id, five)).status, 409)

    const { reviews } = await call('GET', '/api/dishes/double-smash/reviews')
    assert.deepEqual([reviews.length, reviews[0].author, reviews[0].rating, reviews[0].user], [1, 'Nimal', 5, undefined])
    const dishOf = async () => (await call('GET', '/api/menu')).dishes.find((dish) => dish.id === 'double-smash')
    assert.equal((await dishOf()).reviewCount, 1)
    await seedMenu()
    assert.equal((await dishOf()).reviewCount, 1, 'reviews survive a restart')
    const tiramisu = (await call('GET', '/api/menu')).dishes.find((dish) => dish.id === 'tiramisu')
    assert.equal(tiramisu.rating, null, 'a dish nobody rated has no rating')
  })

  await t.test('staff price changes survive a restart and are what customers pay', async () => {
    const change = (body, token = staff) => call('PATCH', '/api/staff/dishes/double-smash', { token, body })
    assert.equal((await change({ price: 1 }, customer)).status, 403)
    for (const price of [0, -5, 1.5, '100', null]) assert.equal((await change({ price })).status, 400)
    assert.equal((await change({})).status, 400)
    assert.equal((await change({ price: 5000, name: 'Smash deluxe' })).dish.price, 5000)
    await seedMenu()
    const { order } = await call('POST', '/api/orders', { token: customer, body: { items: [{ dishId: 'double-smash', quantity: 1 }], delivery } })
    assert.deepEqual([order.items[0].name, order.subtotal], ['Smash deluxe', 5000])
    const restored = (await change({ price: 4350, name: 'The double smash' })).dish
    assert.deepEqual([restored.price, restored.name], [4350, 'The double smash'])
    assert.equal((await Dish.findOne({ slug: 'double-smash' })).overrides?.price, undefined)
  })

  await t.test('order history comes in pages', async () => {
    const pager = (await signUp('pager@example.com')).token
    for (let i = 0; i < 12; i += 1) await call('POST', '/api/orders', { token: pager, body: orderBody() })
    const first = await call('GET', '/api/orders', { token: pager })
    assert.equal(first.orders.length, 10)
    const second = await call('GET', `/api/orders?before=${encodeURIComponent(first.next)}`, { token: pager })
    assert.deepEqual([second.orders.length, second.next], [2, null])
    assert.equal(new Set([...first.orders, ...second.orders].map((order) => order.id)).size, 12)
    assert.equal((await call('GET', '/api/orders?before=nonsense', { token: pager })).status, 400)
  })

  await t.test('a new password signs out other devices', async () => {
    const token = (await signUp('changer@example.com')).token
    const change = (currentPassword, newPassword) => call('POST', '/api/account/password', { token, body: { currentPassword, newPassword } })
    assert.equal((await change('wrong-one', 'brand-new-1')).status, 400)
    assert.equal((await change('secret-12', 'short')).status, 400)
    const changed = await change('secret-12', 'brand-new-1')
    assert.equal(changed.status, 200)
    assert.equal((await call('GET', '/api/auth/me', { token })).status, 401)
    assert.equal((await call('GET', '/api/auth/me', { token: changed.token })).status, 200)
    assert.equal((await call('POST', '/api/auth/login', { body: { email: 'changer@example.com', password: 'secret-12' } })).status, 401)
  })

  await t.test('profile and saved addresses', async () => {
    assert.equal((await call('PATCH', '/api/account', { token: other, body: { name: '  Kamal Silva ', role: 'staff' } })).user.name, 'Kamal Silva')
    assert.equal((await call('GET', '/api/auth/me', { token: other })).user.role, 'customer')
    const add = () => call('POST', '/api/account/addresses', { token: other, body: { label: 'Home', address: delivery.address, phone: delivery.phone } })
    const results = await Promise.all(Array.from({ length: 7 }, add))
    assert.equal(results.filter((result) => result.status === 201).length, 5)
    const { user } = await call('GET', '/api/auth/me', { token: other })
    assert.equal(user.addresses.length, 5)
    const removed = await call('DELETE', `/api/account/addresses/${user.addresses[0].id}`, { token: other })
    assert.equal(removed.user.addresses.length, 4)
    // Another customer's address is simply not found in one's own list.
    await call('DELETE', `/api/account/addresses/${user.addresses[1].id}`, { token: customer })
    assert.equal((await call('GET', '/api/auth/me', { token: other })).user.addresses.length, 4)
  })

  await t.test('the sales report leaves cancelled orders out', async () => {
    const report = () => call('GET', '/api/staff/report?days=7', { token: staff })
    assert.equal((await call('GET', '/api/staff/report', { token: customer })).status, 403)
    assert.equal((await call('GET', '/api/staff/report?days=9999', { token: staff })).status, 400)
    const before = await report()
    const { order } = await call('POST', '/api/orders', { token: customer, body: orderBody() })
    const during = await report()
    assert.deepEqual([during.orders, during.revenue], [before.orders + 1, before.revenue + Math.round(order.total)])
    await call('POST', `/api/orders/${order.id}/cancel`, { token: customer })
    const after = await report()
    assert.deepEqual([after.orders, after.cancelled], [before.orders, before.cancelled + 1])
    assert.equal(after.days.length, 7)
    assert.equal(after.deliveryMinutes, 0)
  })

  await t.test('live events reach the customer and staff, not other customers', async () => {
    const listen = async (token) => {
      const abort = new AbortController()
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/events`, { headers: { Authorization: `Bearer ${token}` }, signal: abort.signal })
      assert.match(response.headers.get('content-type'), /text\/event-stream/)
      let seen = ''
      const reading = (async () => {
        for await (const chunk of response.body) seen += Buffer.from(chunk).toString()
      })().catch(() => {})
      return { seen: () => seen, stop: async () => { abort.abort(); await reading } }
    }
    const listeners = await Promise.all([customer, other, staff].map(listen))
    await call('POST', '/api/orders', { token: customer, body: orderBody() })
    await new Promise((resolve) => { setTimeout(resolve, 150) })
    assert.deepEqual(listeners.map((listener) => listener.seen().includes('event: orders')), [true, false, true])
    await Promise.all(listeners.map((listener) => listener.stop()))
    assert.equal((await call('GET', '/api/events')).status, 401)
  })

  const shopBody = { name: "Amma's Kitchen", address: '5 Temple Road, Kandy', phone: '081 222 3344' }
  const kottu = { name: 'Chicken kottu', description: 'Chopped roti with gravy', price: 950, category: 'Comfort food', time: '20–30 min' }
  const decide = (id, body, token = staff) => call('PATCH', `/api/staff/shops/${id}`, { token, body })
  const onMenu = async (id) => (await call('GET', '/api/menu')).dishes.find((dish) => dish.id === id)
  const owner = (await signUp('owner@example.com')).token
  const rival = (await signUp('rival@example.com')).token
  let shop
  let dish

  await t.test('a shop can post dishes only after staff approve it', async () => {
    assert.equal((await call('POST', '/api/shop', { body: shopBody })).status, 401)
    assert.equal((await call('GET', '/api/shop', { token: owner })).shop, null)
    assert.equal((await call('POST', '/api/shop', { token: owner, body: { ...shopBody, name: 'the good  burger' } })).status, 409)
    const registered = await call('POST', '/api/shop', { token: owner, body: { ...shopBody, status: 'approved' } })
    shop = registered.shop
    assert.deepEqual([registered.status, shop.status], [201, 'pending'])
    assert.equal((await call('POST', '/api/shop', { token: owner, body: { ...shopBody, name: 'Second shop' } })).status, 409)
    assert.equal((await call('POST', '/api/shop', { token: rival, body: { ...shopBody, name: 'AMMA S kitchen' } })).status, 409)
    assert.equal((await call('POST', '/api/shop/dishes', { token: owner, body: kottu })).status, 403)

    assert.equal((await call('GET', '/api/staff/shops', { token: owner })).status, 403)
    assert.equal((await decide(shop.id, { status: 'approved' }, owner)).status, 403)
    assert.equal((await decide(shop.id, { status: 'rejected' })).status, 400)
    assert.equal((await decide(shop.id, { status: 'pending' })).status, 400)
    await decide(shop.id, { status: 'rejected', reason: 'The phone number does not work.' })
    assert.equal((await call('GET', '/api/shop', { token: owner })).shop.reason, 'The phone number does not work.')
    assert.equal((await call('POST', '/api/shop', { token: owner, body: shopBody })).shop.status, 'pending')
    const listed = (await call('GET', '/api/staff/shops', { token: staff })).shops[0]
    assert.deepEqual([listed.name, listed.owner.email], [shopBody.name, 'owner@example.com'])
    assert.equal((await decide(shop.id, { status: 'approved' })).shop.status, 'approved')
  })

  await t.test('owners manage their own dishes only', async () => {
    const posted = await call('POST', '/api/shop/dishes', { token: owner, body: { ...kottu, restaurant: 'Pizzeria Luca', rating: 5 } })
    dish = posted.dish
    assert.equal(posted.status, 201)
    assert.deepEqual([dish.restaurant, dish.rating], [shopBody.name, null])
    assert.equal((await onMenu(dish.id)).price, 950)

    const theirs = (await call('POST', '/api/shop', { token: rival, body: { ...shopBody, name: 'Rival' } })).shop
    await decide(theirs.id, { status: 'approved' })
    const path = `/api/shop/dishes/${dish.id}`
    assert.equal((await call('PATCH', path, { token: rival, body: { price: 1 } })).status, 404)
    assert.equal((await call('DELETE', path, { token: rival })).status, 404)
    assert.equal((await call('PATCH', '/api/shop/dishes/double-smash', { token: owner, body: { price: 1 } })).status, 404)
    assert.equal((await call('GET', '/api/shop/dishes', { token: rival })).dishes.length, 0)

    // A correction by staff counts until the owner changes the same field.
    await call('PATCH', `/api/staff/dishes/${dish.id}`, { token: staff, body: { price: 900 } })
    assert.equal((await onMenu(dish.id)).price, 900)
    assert.equal((await call('PATCH', path, { token: owner, body: { price: 1000 } })).dish.price, 1000)
    assert.equal((await onMenu(dish.id)).price, 1000)
    await seedMenu()
    assert.equal((await onMenu(dish.id)).price, 1000, 'shop dishes survive a restart')
  })

  await t.test('dish photos', async () => {
    const base = `http://127.0.0.1:${server.address().port}`
    const jpeg = (size) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size, 7)])
    const put = async (token, body) => {
      const response = await fetch(`${base}/api/shop/dishes/${dish.id}/photo`, { method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/jpeg' }, body })
      return { status: response.status, ...(await response.json()) }
    }
    assert.equal((await put(owner, Buffer.from('<svg onload="alert(1)"></svg>'))).status, 400)
    assert.equal((await put(owner, jpeg(700 * 1024))).status, 413)
    assert.equal((await put(rival, jpeg(100))).status, 404)
    await put(owner, jpeg(100))
    const { image } = (await put(owner, jpeg(200 * 1024))).dish
    assert.equal(await Photo.countDocuments(), 1, 'the old photo is gone')
    const shown = await fetch(`${base}/api/photos/${image.replace('upload/', '')}`)
    assert.deepEqual([shown.status, shown.headers.get('content-type'), shown.headers.get('x-content-type-options')], [200, 'image/jpeg', 'nosniff'])
    assert.equal((await shown.arrayBuffer()).byteLength, 200 * 1024 + 4)
    assert.equal((await fetch(`${base}/api/photos/nonsense`)).status, 404)
  })

  await t.test('a shop sees and prepares only its part of an order', async () => {
    const items = [{ dishId: dish.id, quantity: 2 }, { dishId: 'double-smash', quantity: 1 }]
    const place = async () => (await call('POST', '/api/orders', { token: customer, body: orderBody({ items }) })).order
    const move = (token, id, status) => call('PATCH', `/api/shop/orders/${id}`, { token, body: { status } })
    const order = await place()
    const seen = (await call('GET', '/api/shop/orders', { token: owner })).active.find((item) => item.id === order.id)
    assert.deepEqual([seen.items.length, seen.total, seen.customer, seen.shopStatus], [1, 2000, 'Nimal', 'waiting'])
    assert.ok(!JSON.stringify(seen).includes('Galle Road') && !JSON.stringify(seen).includes('077'))
    assert.equal((await call('GET', '/api/shop/orders', { token: rival })).active.length, 0)
    assert.equal((await move(rival, order.id, 'preparing')).status, 404)
    assert.equal((await move(owner, order.id, 'ready')).status, 409)
    assert.equal((await move(owner, order.id, 'delivered')).status, 400)

    const started = await move(owner, order.id, 'preparing')
    assert.deepEqual([started.order.shopStatus, started.order.status], ['preparing', 'preparing'])
    assert.equal((await call('POST', `/api/orders/${order.id}/cancel`, { token: customer })).status, 409)
    assert.equal((await move(owner, order.id, 'ready')).order.nextStatus, null)
    const forStaff = (await call('GET', '/api/staff/orders', { token: staff })).active.find((item) => item.id === order.id)
    assert.deepEqual(forStaff.shops, [{ name: shopBody.name, status: 'ready' }])

    // Staff started this one first; the shop can still report its own part.
    const second = await place()
    await call('PATCH', `/api/staff/orders/${second.id}`, { token: staff, body: { status: 'preparing' } })
    assert.equal((await move(owner, second.id, 'preparing')).order.shopStatus, 'preparing')

    const cancelled = await place()
    await call('POST', `/api/orders/${cancelled.id}/cancel`, { token: customer })
    assert.equal((await move(owner, cancelled.id, 'preparing')).status, 409)
  })

  await t.test('a suspended shop leaves the menu, and comes back with its dishes', async () => {
    await decide(shop.id, { status: 'rejected', reason: 'Complaints' })
    assert.equal(await onMenu(dish.id), undefined)
    const order = () => call('POST', '/api/orders', { token: customer, body: orderBody({ items: [{ dishId: dish.id, quantity: 1 }] }) })
    assert.equal((await order()).status, 409)
    assert.equal((await call('GET', '/api/shop/dishes', { token: owner })).status, 403)
    await call('POST', '/api/shop', { token: owner, body: { ...shopBody, name: 'Amma New' } })
    await decide(shop.id, { status: 'approved' })
    assert.equal((await onMenu(dish.id)).restaurant, 'Amma New')
    assert.equal((await order()).status, 201)
    assert.equal((await call('DELETE', `/api/shop/dishes/${dish.id}`, { token: owner })).status, 200)
    assert.equal(await onMenu(dish.id), undefined)
    assert.equal(await Photo.countDocuments(), 0)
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
