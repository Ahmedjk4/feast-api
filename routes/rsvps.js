const apiError = require('../utils/apiError')

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u

module.exports = function (app, { settings, airtable }) {
  function requireAirtable(req, res, next) {
    if (!settings.baseId || !settings.airtablePat) {
      return next(apiError(503, 'RSVP storage is awaiting configuration'))
    }
    next()
  }

  app.post('/api/rsvps', requireAirtable, async (req, res) => {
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
