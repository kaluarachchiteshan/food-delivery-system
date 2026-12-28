require('dotenv').config()

const mongoose = require('mongoose')
const app = require('./app')
const config = require('./lib/config')
const { seedMenu } = require('./lib/seed')

const RETRY_DELAY_MS = 5000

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
