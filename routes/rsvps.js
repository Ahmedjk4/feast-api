const { rateLimit } = require('express-rate-limit')
const apiError = require('../utils/apiError')

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u

module.exports = function (app, { settings, airtable }) {
  const limitRsvps = rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many RSVP attempts. Try again later.' }
  })

  function requireWebsite(req, res, next) {
    if (!settings.frontendUrl) return next(apiError(503, 'RSVPs are closed until the Feast website is configured'))
    if (req.get('Origin') !== settings.frontendUrl.origin) {
      return next(apiError(403, 'RSVPs must come from the Feast website'))
    }
    next()
  }

  function requireAirtable(req, res, next) {
    if (!settings.baseId || !settings.airtablePat) {
      return next(apiError(503, 'RSVP storage is awaiting configuration'))
    }
    next()
  }

  app.post('/api/rsvps', requireWebsite, requireAirtable, limitRsvps, async (req, res) => {
    const email = typeof req.body?.email === 'string' && req.body.email.trim().toLowerCase()
    if (!email || email.length > 254 || !emailPattern.test(email)) {
      throw apiError(400, 'Send a valid email address')
    }

    await airtable.saveRsvp(email)
    res.json({ ok: true })
  })

  app.get('/api/rsvps/count', requireAirtable, async (req, res) => {
    res.json({ count: await airtable.countRsvps() })
  })
}
