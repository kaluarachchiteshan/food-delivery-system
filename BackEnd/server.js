require('dotenv').config({ quiet: true })

const mongoose = require('mongoose')
const app = require('./app')
const config = require('./lib/config')
const events = require('./lib/events')
const log = require('./lib/log')
const { seedMenu } = require('./lib/seed')

const RETRY_DELAY_MS = 5000
const SHUTDOWN_LIMIT_MS = 7000

// Mongoose reconnects on its own after the first connection; these logs show when.
mongoose.connection.on('disconnected', () => log.warn('MongoDB disconnected'))
mongoose.connection.on('reconnected', () => log.info('MongoDB reconnected'))

// mongoose does not retry a failed first connection on its own.
const connectToDatabase = () => {
  mongoose.connect(config.mongoUri)
    .then(async () => {
      log.info('Connected to MongoDB')
      const seeded = await seedMenu()
      log.info(`Menu ready: ${seeded.total} dishes (${seeded.inserted} added, ${seeded.updated} updated)`)
    })
    .catch((error) => {
      log.error(`MongoDB connection error: ${error.message}. Retrying in ${RETRY_DELAY_MS / 1000}s`)
      setTimeout(connectToDatabase, RETRY_DELAY_MS)
    })
}

connectToDatabase()

const server = app.listen(config.port, '0.0.0.0', () => {
  log.info(`Backend listening on port ${config.port}`)
})

const shutdown = (signal) => {
  log.info(`${signal} received, shutting down`)
  server.close(() => {
    mongoose.disconnect().finally(() => process.exit(0))
  })
  events.closeAll()
  // Docker kills the container after 10 seconds; do not wait that long for a slow request.
  setTimeout(() => server.closeAllConnections(), SHUTDOWN_LIMIT_MS).unref()
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
