const { createHash, randomBytes } = require('node:crypto')
const apiError = require('../utils/apiError')
const provider = require('../utils/provider')

const hackClubAuth = 'https://auth.hackclub.com'
const scope = 'email name slack_id verification_status'

module.exports = function (app, { settings, airtable, auth, fetcher }) {
  const request = provider(fetcher)

  app.get('/api/auth/login', auth.configured, (req, res) => {
    const state = randomBytes(32).toString('base64url')
    const verifier = randomBytes(32).toString('base64url')
    auth.setState(res, { state, verifier })

    const url = new URL('/oauth/authorize', hackClubAuth)
    url.search = new URLSearchParams({
      client_id: settings.clientId,
      redirect_uri: settings.callbackUrl,
      response_type: 'code',
      scope,
      state,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256'
    }).toString()
    res.redirect(url.href)
  })

  app.get('/api/auth/callback', auth.configured, async (req, res) => {
    const pending = auth.getState(req)
    auth.clearState(res)
    if (!pending || req.query.state !== pending.state) {
      throw apiError(400, 'Sign-in expired or could not be verified. Start again.')
    }
    if (req.query.error) throw apiError(403, 'Hack Club authorization was declined')
    if (typeof req.query.code !== 'string' || !req.query.code) {
      throw apiError(400, 'Hack Club did not return an authorization code')
    }

    const token = await request(new URL('/oauth/token', hackClubAuth), {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: settings.clientId,
        client_secret: settings.clientSecret,
        redirect_uri: settings.callbackUrl,
        code: req.query.code,
        code_verifier: pending.verifier
      })
    }, 'Hack Club Auth')

    if (typeof token.access_token !== 'string' || !token.access_token) {
      throw apiError(502, 'Hack Club Auth did not return an access token')
    }

    const { identity } = await request(new URL('/api/v1/me', hackClubAuth), {
      headers: { Authorization: `Bearer ${token.access_token}` }
    }, 'Hack Club Auth')

    if (!identity || ![identity.id, identity.first_name, identity.last_name,
      identity.primary_email, identity.verification_status].every(value => typeof value === 'string' && value.trim()) ||
      typeof identity.ysws_eligible !== 'boolean') {
      throw apiError(502, 'Hack Club Auth did not return the required identity fields')
    }

    const user = await airtable.upsertUser(identity)
    auth.signIn(res, user)
    res.redirect(303, settings.frontendUrl?.href || '/api/auth/me')
  })

  app.get('/api/auth/me', auth.configured, auth.requireUser, (req, res) => {
    res.json({ user: auth.profile(req.user, req.isAdmin) })
  })

  app.post('/api/auth/logout', (req, res) => {
    auth.clearState(res)
    auth.signOut(res)
    res.sendStatus(204)
  })
}
