const { createCipheriv, createDecipheriv, hkdfSync, randomBytes } = require('node:crypto')
const apiError = require('./apiError')
const provider = require('./provider')

const origin = 'https://hackatime.hackclub.com'
const reconnect = 'Connect Hackatime again to allow Feast to read your projects'

module.exports = function (settings, fetcher) {
  const request = provider(fetcher)
  const key = hkdfSync('sha256', settings.sessionSecret, '', 'feast-hackatime-token-v1', 32)

  function encryptToken(token, userId, hackatimeId) {
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', key, iv)
    cipher.setAAD(Buffer.from(`${userId}:${hackatimeId}`))
    const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()])
    return [iv, cipher.getAuthTag(), encrypted].map(part => part.toString('base64url')).join('.')
  }

  function userToken(user) {
    const token = user.fields['Hackatime Token']
    const hackatimeId = user.fields['Hackatime ID']
    if (!hackatimeId || typeof token !== 'string') throw apiError(409, reconnect)

    try {
      const [iv, tag, encrypted] = token.split('.').map(part => Buffer.from(part, 'base64url'))
      const decipher = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 })
      decipher.setAAD(Buffer.from(`${user.id}:${hackatimeId}`))
      decipher.setAuthTag(tag)
      return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8')
    } catch {
      throw apiError(409, reconnect)
    }
  }

  async function listProjects(user) {
    const result = await request(new URL('/api/v1/authenticated/projects', origin), {
      headers: { Authorization: `Bearer ${userToken(user)}` },
      unauthorizedMessage: reconnect
    }, 'Hackatime')
    if (!Array.isArray(result?.projects)) throw apiError(502, 'Hackatime did not return projects')

    return result.projects.map(project => {
      if (typeof project?.name !== 'string' || !Number.isFinite(project.total_seconds) || project.total_seconds < 0) {
        throw apiError(502, 'Hackatime returned invalid project time')
      }
      return {
        name: project.name,
        seconds: project.total_seconds,
        hours: Math.round(project.total_seconds / 36) / 100
      }
    })
  }

  return { encryptToken, listProjects }
}
