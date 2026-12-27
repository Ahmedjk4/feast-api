const jwt = require('jsonwebtoken')
const apiError = require('./apiError')

module.exports = function (settings, airtable) {
  const secure = settings.publicUrl.protocol === 'https:'
  const sessionCookie = secure ? '__Host-feast_session' : 'feast_session'
  const stateCookie = secure ? '__Host-feast_oauth' : 'feast_oauth'
  const hackatimeCookie = secure ? '__Host-feast_hackatime' : 'feast_hackatime'
  const options = { httpOnly: true, secure, sameSite: 'lax', path: '/' }

  function isConfigured() {
    return Boolean(settings.baseId && settings.airtablePat && settings.sessionSecret.length >= 32 &&
      settings.clientId && settings.clientSecret)
  }

  function configured(req, res, next) {
    if (!isConfigured()) {
      return next(apiError(503, 'Feast sign-in and submissions are awaiting configuration'))
    }
    next()
  }

  function write(res, cookie, audience, payload, age) {
    const token = jwt.sign(payload, settings.sessionSecret, {
      algorithm: 'HS256',
      issuer: 'feast-api',
      audience,
      expiresIn: age
    })
    res.cookie(cookie, token, { ...options, maxAge: age * 1000 })
  }

  function read(req, cookie, audience) {
    try {
      return jwt.verify(req.cookies[cookie], settings.sessionSecret, {
        algorithms: ['HS256'],
        issuer: 'feast-api',
        audience
      })
    } catch {
      return null
    }
  }

  async function requireUser(req, res, next) {
    const session = read(req, sessionCookie, 'feast-session')
    if (!session?.userId) return next(apiError(401, 'Sign in with Hack Club to continue'))

    const user = await airtable.getUser(session.userId)
    if (!user || user.fields['Hack Club ID'] !== session.identityId) {
      res.clearCookie(sessionCookie, options)
      return next(apiError(401, 'Sign in with Hack Club to continue'))
    }

    req.user = user
    req.isAdmin = settings.adminIds.has(user.fields['Hack Club ID'])
    next()
  }

  function requireAdmin(req, res, next) {
    if (!req.isAdmin) return next(apiError(403, 'Organizer access is required'))
    next()
  }

  function profile(user, isAdmin) {
    const fields = user.fields
    return {
      id: fields['Hack Club ID'],
      firstName: fields['First Name'] || '',
      lastName: fields['Last Name'] || '',
      email: fields.Email || '',
      slackId: fields['Slack ID'] || null,
      hackatimeId: fields['Hackatime ID'] || null,
      verificationStatus: fields['Verification Status'] || null,
      yswsEligible: fields['YSWS Eligible'] === true,
      isAdmin
    }
  }

  return {
    isConfigured,
    configured,
    requireUser,
    requireAdmin,
    profile,
    setState: (res, state) => write(res, stateCookie, 'feast-oauth', state, 600),
    getState: req => read(req, stateCookie, 'feast-oauth'),
    clearState: res => res.clearCookie(stateCookie, options),
    setHackatimeState: (res, state) => write(res, hackatimeCookie, 'feast-hackatime', state, 600),
    getHackatimeState: req => read(req, hackatimeCookie, 'feast-hackatime'),
    clearHackatimeState: res => res.clearCookie(hackatimeCookie, options),
    signIn: (res, user) => write(res, sessionCookie, 'feast-session', {
      userId: user.id,
      identityId: user.fields['Hack Club ID']
    }, 8 * 60 * 60),
    signOut: res => {
      res.clearCookie(sessionCookie, options)
      res.clearCookie(hackatimeCookie, options)
    }
  }
}
