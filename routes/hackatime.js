const { randomBytes } = require('node:crypto')
const apiError = require('../utils/apiError')
const provider = require('../utils/provider')

const origin = 'https://hackatime.hackclub.com'

module.exports = function (app, { settings, airtable, auth, hackatime, fetcher }) {
  const request = provider(fetcher)
  const callbackUrl = new URL('/api/hackatime/callback', settings.publicUrl).href

  function configured(req, res, next) {
    if (!settings.hackatimeClientId || !settings.hackatimeClientSecret) {
      return next(apiError(503, 'Hackatime is awaiting configuration'))
    }
    next()
  }

  const member = [auth.configured, configured, auth.requireUser]

  app.get('/api/hackatime/connect', member, (req, res) => {
    const state = randomBytes(32).toString('base64url')
    auth.setHackatimeState(res, { state, userId: req.user.id })

    const url = new URL('/oauth/authorize', origin)
    url.search = new URLSearchParams({
      client_id: settings.hackatimeClientId,
      redirect_uri: callbackUrl,
      response_type: 'code',
      scope: 'profile read',
      state
    }).toString()
    res.redirect(url.href)
  })

  app.get('/api/hackatime/callback', member, async (req, res) => {
    const pending = auth.getHackatimeState(req)
    auth.clearHackatimeState(res)
    if (!pending || pending.userId !== req.user.id || pending.state !== req.query.state) {
      throw apiError(400, 'Hackatime connection expired. Start again.')
    }
    if (req.query.error) throw apiError(403, 'Hackatime authorization was declined')
    if (typeof req.query.code !== 'string' || !req.query.code) {
      throw apiError(400, 'Hackatime did not return an authorization code')
    }

    const token = await request(new URL('/oauth/token', origin), {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: settings.hackatimeClientId,
        client_secret: settings.hackatimeClientSecret,
        redirect_uri: callbackUrl,
        code: req.query.code
      })
    }, 'Hackatime')
    if (!token || typeof token.access_token !== 'string' || !token.access_token) {
      throw apiError(502, 'Hackatime did not return an access token')
    }
    if (typeof token.scope !== 'string' || !token.scope.split(/\s+/).includes('read')) {
      throw apiError(403, 'Allow the Hackatime read scope to connect your projects')
    }

    const profile = await request(new URL('/api/v1/authenticated/me', origin), {
      headers: { Authorization: `Bearer ${token.access_token}` }
    }, 'Hackatime')
    if (!Number.isSafeInteger(profile?.id) || profile.id < 1) {
      throw apiError(502, 'Hackatime did not return a user ID')
    }

    const id = String(profile.id)
    await airtable.linkHackatime(req.user.id, id, hackatime.encryptToken(token.access_token, req.user.id, id))
    res.redirect(303, settings.frontendUrl?.href || '/api/auth/me')
  })

  app.get('/api/hackatime/projects', auth.configured, auth.requireUser, async (req, res) => {
    res.json({ projects: await hackatime.listProjects(req.user) })
  })
}
