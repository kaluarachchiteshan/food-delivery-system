require('dotenv').config()

const express = require('express')
const mongoose = require('mongoose')
const cors = require('cors')
const config = require('./lib/config')
const { seedMenu } = require('./lib/seed')
const authRoute = require('./routes/auth')
const menuRoute = require('./routes/menu')
const ordersRoute = require('./routes/orders')

const app = express()
const RETRY_DELAY_MS = 5000

app.use(cors())
app.use(express.json({ limit: '50kb' }))

// Reports unhealthy until MongoDB is reachable, so Docker and proxies can rely on it.
app.get('/api/health', (request, response) => {
  const databaseConnected = mongoose.connection.readyState === 1
  response
    .status(databaseConnected ? 200 : 503)
    .json({ status: databaseConnected ? 'ok' : 'unavailable', database: databaseConnected })
})

// Without a database every route below would hang until mongoose gives up.
app.use('/api', (request, response, next) => {
  if (mongoose.connection.readyState === 1) return next()
  return response.status(503).json({ message: 'The service is starting up. Please try again in a moment.' })
})

app.use('/api/auth', authRoute)
app.use('/api', menuRoute)
app.use('/api/orders', ordersRoute)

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
  console.error(error)
  return response.status(500).json({ message: 'Something went wrong on our side. Please try again.' })
})

// Mongoose reconnects on its own after the first connection; these logs show when.
mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected'))
mongoose.connection.on('reconnected', () => console.log('MongoDB reconnected'))

// mongoose does not retry a failed first connection on its own.
const connectToDatabase = () => {
  mongoose.connect(config.mongoUri)
    .then(async () => {
      console.log('Connected to MongoDB')
      const seeded = await seedMenu()
      console.log(`Menu ready: ${seeded.total} dishes (${seeded.inserted} added, ${seeded.updated} updated)`)
    })
    .catch((error) => {
      console.error(`MongoDB connection error: ${error.message}. Retrying in ${RETRY_DELAY_MS / 1000}s`)
      setTimeout(connectToDatabase, RETRY_DELAY_MS)
    })
}

connectToDatabase()

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`Backend listening on port ${config.port}`)
})

const shutdown = (signal) => {
  console.log(`${signal} received, shutting down`)
  server.close(() => {
    mongoose.disconnect().finally(() => process.exit(0))
  })
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
