// Limits repeated requests, counted in memory. Enough for a single backend
// container; several containers would need a shared store.
const rateLimit = ({ windowMs, max, keyOf, message }) => {
  const hits = new Map()

  return (req, res, next) => {
    const now = Date.now()
    // Drop expired entries so the map cannot grow without end.
    if (hits.size > 5000) {
      for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key)
    }

    const key = keyOf(req)
    let entry = hits.get(key)
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs }
      hits.set(key, entry)
    }
    entry.count += 1
    // Lets a route forget the count, for example after a successful sign-in.
    req.resetRateLimit = () => hits.delete(key)

    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)))
      return res.status(429).json({ message })
    }
    return next()
  }
}

module.exports = { rateLimit }
