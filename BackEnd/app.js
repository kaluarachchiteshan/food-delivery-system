// The API without the server or the database connection, so tests can use it.
const express = require('express')
const mongoose = require('mongoose')
const cors = require('cors')
const helmet = require('helmet')
const log = require('./lib/log')
const { rateLimit } = require('./middleware/rateLimit')
const { requestLog } = require('./middleware/requestLog')
const accountRoute = require('./routes/account')
const authRoute = require('./routes/auth')
const eventsRoute = require('./routes/events')
const menuRoute = require('./routes/menu')
const ordersRoute = require('./routes/orders')
const shopRoute = require('./routes/shop')
const staffRoute = require('./routes/staff')

const app = express()

// Requests arrive through proxies on private networks (Nginx, and Caddy on the VM).
// Trusting only those makes req.ip the visitor's address.
app.set('trust proxy', ['loopback', 'linklocal', 'uniquelocal'])

app.use(requestLog)
app.use(helmet())
app.use(cors())
app.use(express.json({ limit: '50kb' }))

// Reports unhealthy until MongoDB is reachable, so Docker and proxies can rely on it.
app.get('/api/health', (request, response) => {
  const databaseConnected = mongoose.connection.readyState === 1
  response
    .status(databaseConnected ? 200 : 503)
    .json({ status: databaseConnected ? 'ok' : 'unavailable', database: databaseConnected })
})

// Generous, because a whole campus can share one address; it only stops floods.
app.use('/api', rateLimit({
  windowMs: 60 * 1000,
  max: 1200,
  keyOf: (request) => request.ip,
  message: 'Too many requests. Please slow down and try again in a minute.',
}))

// Without a database every route below would hang until mongoose gives up.
app.use('/api', (request, response, next) => {
  if (mongoose.connection.readyState === 1) return next()
  return response.status(503).json({ message: 'The service is starting up. Please try again in a moment.' })
})

app.use('/api/auth', authRoute)
app.use('/api/account', accountRoute)
app.use('/api/events', eventsRoute)
app.use('/api', menuRoute)
app.use('/api/orders', ordersRoute)
app.use('/api/shop', shopRoute)
app.use('/api/staff', staffRoute)

app.use((request, response) => {
  response.status(404).json({ message: 'Route not found' })
})

// Express 5 sends errors from async routes here. Always answer with JSON.
app.use((error, request, response, next) => {
  if (response.headersSent) return next(error)
  if (error.type === 'entity.parse.failed') {
    return response.status(400).json({ message: 'The request body is not valid JSON.' })
  }
  if (error.type === 'entity.too.large') {
    return response.status(413).json({ message: 'The request is too large.' })
  }
  log.error(error.message, { id: request.id, path: request.path, stack: error.stack })
  return response.status(500).json({ message: 'Something went wrong on our side. Please try again.', requestId: request.id })
})

module.exports = app
