const provider = require('./provider')

module.exports = function (settings, fetcher) {
  const request = provider(fetcher)
  const base = `https://api.airtable.com/v0/${encodeURIComponent(settings.baseId)}`

  async function send(table, { id, method = 'GET', query, body } = {}) {
    const url = new URL(`${base}/${encodeURIComponent(table)}`)
    if (id) url.pathname += `/${encodeURIComponent(id)}`
    if (query) url.search = new URLSearchParams(query).toString()

    return request(url, {
      method,
      headers: {
        Authorization: `Bearer ${settings.airtablePat}`,
        'Content-Type': 'application/json'
      },
      body: body && JSON.stringify(body),
      allowMissing: Boolean(id && method === 'GET')
    }, 'Airtable')
  }

  function equals(field, value) {
    return `{${field}}=${JSON.stringify(value)}`
  }

  async function upsertUser(identity) {
    const { records } = await send(settings.usersTable, {
      method: 'PATCH',
      body: {
        performUpsert: { fieldsToMergeOn: ['Hack Club ID'] },
        records: [{
          fields: {
            'Hack Club ID': identity.id,
            'First Name': identity.first_name,
            'Last Name': identity.last_name,
            Email: identity.primary_email,
            'Slack ID': identity.slack_id || null,
            'Verification Status': identity.verification_status,
            'YSWS Eligible': identity.ysws_eligible === true
          }
        }]
      }
    })
    return records[0]
  }

  async function list(table, query) {
    const { records, offset } = await send(table, { query })
    return { records, offset: offset || null }
  }

  return {
    equals,
    upsertUser,
    getUser: id => send(settings.usersTable, { id }),
    listProjects: query => list(settings.projectsTable, query),
    getProject: id => send(settings.projectsTable, { id }),
    createProject: fields => send(settings.projectsTable, { method: 'POST', body: { fields } }),
    updateProject: (id, fields) => send(settings.projectsTable, { id, method: 'PATCH', body: { fields } })
  }
}
