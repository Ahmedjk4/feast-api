const express = require('express')
const cookieParser = require('cookie-parser')
const cors = require('cors')
const config = require('./config')
const health = require('./routes/health')
const authRoutes = require('./routes/auth')
const projectRoutes = require('./routes/projects')
const adminRoutes = require('./routes/admin')
const rsvpRoutes = require('./routes/rsvps')
const hackatimeRoutes = require('./routes/hackatime')
const contactRoutes = require('./routes/contact')
const createAirtable = require('./utils/airtable')
const createAuth = require('./utils/auth')
const createHackatime = require('./utils/hackatime')

function createApp(settings = config, fetcher = fetch) {
  const app = express()
  const origins = new Set([settings.publicUrl.origin, settings.frontendUrl?.origin].filter(Boolean))
  const airtable = createAirtable(settings, fetcher)
  const auth = createAuth(settings, airtable)
  const hackatime = createHackatime(settings, fetcher)

  app.disable('x-powered-by')
  if (settings.trustedProxyIps?.length) app.set('trust proxy', settings.trustedProxyIps)
  app.use((req, res, next) => {
    res.set({
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff'
    })
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      if (req.headers.origin && !origins.has(req.headers.origin)) {
        return res.status(403).json({ error: 'Origin is not allowed' })
      }
      if (!req.is('application/json')) {
        return res.status(415).json({ error: 'Send application/json' })
      }
    }
    next()
  })
  app.use(cors({ origin: Array.from(origins), credentials: true }))
  app.use(express.json({ limit: '32kb' }))
  app.use(cookieParser())

  health(app, auth)
  authRoutes(app, { settings, airtable, auth, fetcher })
  projectRoutes(app, { airtable, auth, hackatime })
  adminRoutes(app, { airtable, auth })
  rsvpRoutes(app, { settings, airtable })
  hackatimeRoutes(app, { settings, airtable, auth, hackatime, fetcher })
  contactRoutes(app, { settings, airtable })
  app.use((req, res) => res.status(404).json({ error: 'Route not found' }))
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err)

    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid JSON body' })
    }
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request body is too large' })
    }
    if (err.statusCode && err.publicMessage) {
      return res.status(err.statusCode).json({ error: err.publicMessage })
    }

    console.error('Feast request failed:', err.name, err.code || '')
    return res.status(500).json({ error: 'Internal server error' })
  })

  return app
}

if (require.main === module) {
  createApp().listen(config.port, config.host, () => {
    console.log(`Feast API listening on ${config.host}:${config.port}`)
  })
}

module.exports = createApp
