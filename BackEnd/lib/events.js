// Tells open browsers that something changed. An event carries no data: the
// browser then loads the change through the normal, permission-checked API.
// Kept in memory, which suits a single backend container. With several, browsers
// connected to another one still catch up through their regular refresh.
const MAX_STREAMS_PER_USER = 6
const HEARTBEAT_MS = 25000 // below Nginx's 60 second limit for a silent connection

const streams = new Set()

const send = (stream, type) => stream.res.write(`event: ${type}\ndata: {}\n\n`)

const openStream = (user, res) => {
  const mine = [...streams].filter((stream) => stream.userId === user.id)
  // Many tabs: the oldest one goes back to its regular refresh.
  if (mine.length >= MAX_STREAMS_PER_USER) mine[0].res.end()

  const stream = { userId: user.id, isStaff: user.role === 'staff', res }
  streams.add(stream)
  const heartbeat = setInterval(() => res.write(': still here\n\n'), HEARTBEAT_MS)
  res.once('close', () => {
    clearInterval(heartbeat)
    streams.delete(stream)
  })
  send(stream, 'ready')
}

const tell = (type, userIds) => {
  const ids = new Set(userIds.map(String))
  for (const stream of streams) if (stream.isStaff || ids.has(stream.userId)) send(stream, type)
}

// An order changed: its customer, the shops that cook it and all staff want to know.
const orderChanged = (order) => tell('orders', [order.user, ...order.shops.map((part) => part.owner)])

// A shop registered, or staff decided about it.
const shopChanged = (shop) => tell('shops', [shop.owner])

const menuChanged = () => { for (const stream of streams) send(stream, 'menu') }

// Open streams would otherwise keep the server from shutting down.
const closeAll = () => { for (const stream of streams) stream.res.end() }

module.exports = { openStream, orderChanged, shopChanged, menuChanged, closeAll }
