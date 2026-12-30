const crypto = require('crypto')
const log = require('../lib/log')

// Gives every request an id (also sent back as X-Request-Id, and shown with
// server errors) and logs one line when it ends. Never logs bodies or tokens.
const requestLog = (req, res, next) => {
  req.id = crypto.randomUUID()
  res.set('X-Request-Id', req.id)
  const path = req.originalUrl.split('?')[0]
  // Docker asks for the health every few seconds.
  if (path === '/api/health') return next()

  const start = process.hrtime.bigint()
  res.once('close', () => {
    log.request({
      id: req.id,
      method: req.method,
      path,
      status: res.statusCode,
      ms: Number((process.hrtime.bigint() - start) / 1000000n),
      user: req.userId,
    })
  })
  return next()
}

module.exports = { requestLog }
