const path = require('node:path')
const { isIP } = require('node:net')

try {
  process.loadEnvFile(path.join(__dirname, '.env'))
} catch (err) {
  if (err.code !== 'ENOENT') throw err
}

const env = process.env
const production = env.NODE_ENV === 'production'
const host = env.HOST || '127.0.0.1'
const port = Number(env.PORT || 3018)

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be between 1 and 65535')
}

const publicUrl = new URL(env.PUBLIC_URL || `http://localhost:${port}`)
const frontendUrl = env.FRONTEND_URL ? new URL(env.FRONTEND_URL) : null
const trustedProxyIps = (env.TRUSTED_PROXY_IPS || '').split(',').map(ip => ip.trim()).filter(Boolean)

if (trustedProxyIps.some(ip => !isIP(ip))) {
  throw new Error('TRUSTED_PROXY_IPS must contain IP addresses separated by commas')
}

for (const url of [publicUrl, frontendUrl].filter(Boolean)) {
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
    url.pathname !== '/' || url.search || url.hash || (production && url.protocol !== 'https:')) {
    throw new Error('PUBLIC_URL and FRONTEND_URL must be origins and must use HTTPS in production')
  }
}

module.exports = {
  host,
  port,
  publicUrl,
  frontendUrl,
  trustedProxyIps,
  callbackUrl: new URL('/api/auth/callback', publicUrl).href,
  sessionSecret: env.SESSION_SECRET || '',
  clientId: env.HCA_CLIENT_ID || '',
  clientSecret: env.HCA_CLIENT_SECRET || '',
  hackatimeClientId: env.HACKATIME_CLIENT_ID || '',
  hackatimeClientSecret: env.HACKATIME_CLIENT_SECRET || '',
  baseId: env.AIRTABLE_BASE_ID || '',
  airtablePat: env.AIRTABLE_PAT || '',
  usersTable: env.AIRTABLE_USERS_TABLE || 'Users',
  projectsTable: env.AIRTABLE_PROJECTS_TABLE || 'Projects',
  rsvpsTable: env.AIRTABLE_RSVPS_TABLE || 'RSVPs',
  contactTable: env.AIRTABLE_CONTACT_TABLE || 'Contact Messages',
  adminIds: new Set((env.FEAST_ADMIN_IDS || '').split(',').map(id => id.trim()).filter(Boolean))
}
