const { rateLimit } = require('express-rate-limit')
const apiError = require('../utils/apiError')

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u

module.exports = function (app, { settings, airtable }) {
  const limitMessages = rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many messages. Try again later.' }
  })

  function requireWebsite(req, res, next) {
    if (!settings.frontendUrl || !settings.baseId || !settings.airtablePat) {
      return next(apiError(503, 'The contact form is awaiting configuration'))
    }
    if (req.get('Origin') !== settings.frontendUrl.origin) {
      return next(apiError(403, 'Send messages from the Feast website'))
    }
    next()
  }

  app.post('/api/contact', requireWebsite, limitMessages, async (req, res) => {
    const email = typeof req.body?.email === 'string' && req.body.email.trim()
    const message = typeof req.body?.message === 'string' && req.body.message.trim()

    if (!email || email.length > 254 || !emailPattern.test(email)) {
      throw apiError(400, 'Send a valid email address')
    }
    if (!message || message.length > 5000) {
      throw apiError(400, 'Send a message between 1 and 5000 characters')
    }

    await airtable.saveContact(email, message)
    res.status(201).json({ ok: true })
  })
}
