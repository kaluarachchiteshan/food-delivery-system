const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const { openStream } = require('../lib/events');

// GET /api/events  ->  text/event-stream with "orders" and "menu" events
router.get('/', requireAuth, (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-store',
    // Nginx passes each event on at once instead of collecting them.
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  openStream(req.user, res);
});

module.exports = router;
