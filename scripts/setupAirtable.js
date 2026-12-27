const config = require('../config')
const { setTimeout: delay } = require('node:timers/promises')

const field = (name, type = 'singleLineText', options) => ({ name, type, options })
const number = (name, precision = 2) => field(name, 'number', { precision })

async function main() {
  const token = process.env.AIRTABLE_SETUP_PAT
  if (!/^app[A-Za-z0-9]{14}$/.test(config.baseId) || !token) {
    throw new Error('Set AIRTABLE_BASE_ID and AIRTABLE_SETUP_PAT before running this script')
  }

  const endpoint = `https://api.airtable.com/v0/meta/bases/${config.baseId}/tables`
  async function request(method, body, path = '') {
    await delay(250)
    const response = await fetch(endpoint + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
      redirect: 'error'
    })
    const data = await response.json()
    if (!response.ok) {
      throw new Error(`Airtable ${method} ${body?.name || path || 'tables'} returned ${response.status}: ${data.error?.type || 'request failed'}`)
    }
    return data
  }

  const { tables } = await request('GET')

  async function ensureTable(name, fields) {
    const existing = tables.find(table => table.name === name || table.id === name)
    if (!existing) {
      if (/^tbl[A-Za-z0-9]{14}$/.test(name)) throw new Error(`Table ${name} was not found`)
      const table = await request('POST', { name, fields })
      console.log(`Created ${table.name} (${table.id})`)
      return table
    }

    const fieldPath = `/${existing.id}/fields`
    if (process.argv.includes('--adopt-template')) {
      const primary = existing.fields.find(item => item.id === existing.primaryFieldId)
      if (primary?.name === 'Name' && primary.type === 'singleLineText' &&
        !existing.fields.some(item => item.name === fields[0].name)) {
        await request('PATCH', { name: fields[0].name }, `${fieldPath}/${primary.id}`)
        primary.name = fields[0].name
      }

      const status = existing.fields.find(item => item.name === 'Status')
      const expectedStatus = fields.find(item => item.name === 'Status')
      if (status?.type === 'singleSelect' && expectedStatus &&
        expectedStatus.options.choices.some(choice => !status.options?.choices?.some(item => item.name === choice.name)) &&
        !existing.fields.some(item => item.name === 'Original Status')) {
        await request('PATCH', { name: 'Original Status' }, `${fieldPath}/${status.id}`)
        status.name = 'Original Status'
      }
    }

    const incompatible = fields.filter(expected => {
      const actual = existing.fields.find(item => item.name === expected.name)
      if (!actual) return false
      if (actual.type !== expected.type) return true
      if (expected.type === 'multipleRecordLinks') {
        return actual.options?.linkedTableId !== expected.options.linkedTableId
      }
      if (expected.type === 'singleSelect') {
        return expected.options.choices.some(choice => !actual.options?.choices?.some(item => item.name === choice.name))
      }
      if (expected.type === 'number') return actual.options?.precision !== expected.options.precision
      return false
    })
    if (incompatible.length) {
      throw new Error(`${name} has incompatible fields: ${incompatible.map(item => item.name).join(', ')}`)
    }

    for (const expected of fields) {
      if (existing.fields.some(item => item.name === expected.name)) continue
      existing.fields.push(await request('POST', expected, fieldPath))
      console.log(`Added ${existing.name} / ${expected.name}`)
    }
    console.log(`Verified ${existing.name} (${existing.id})`)
    return existing
  }

  const users = await ensureTable(config.usersTable, [
    field('Hack Club ID'),
    field('First Name'),
    field('Last Name'),
    field('Email', 'email'),
    field('Slack ID'),
    field('Hackatime ID'),
    field('Hackatime Token', 'multilineText'),
    field('Verification Status'),
    field('YSWS Eligible', 'checkbox', { icon: 'check', color: 'greenBright' })
  ])

  await ensureTable(config.contactTable, [
    field('Email', 'email'),
    field('Message', 'multilineText')
  ])

  await ensureTable(config.projectsTable, [
    field('Title'),
    field('Program'),
    field('Owner', 'multipleRecordLinks', { linkedTableId: users.id }),
    field('Owner ID'),
    field('Submission Key'),
    field('Description', 'multilineText'),
    field('Code URL', 'url'),
    field('Playable URL', 'url'),
    field('Screenshot URL', 'url'),
    number('Claimed Hours'),
    field('Time Evidence', 'multilineText'),
    field('Hackatime Project'),
    number('Tracked Hours'),
    field('Previous Project ID'),
    field('Status', 'singleSelect', {
      choices: ['submitted', 'changes_requested', 'approved', 'rejected'].map(name => ({ name }))
    }),
    number('Revision', 0),
    number('Approved Hours'),
    field('Feedback', 'multilineText'),
    field('Hours Justification', 'multilineText'),
    field('Duplicate Justification', 'multilineText'),
    field('Reviewer ID'),
    field('Reviewed At', 'dateTime', {
      dateFormat: { name: 'iso', format: 'YYYY-MM-DD' },
      timeFormat: { name: '24hour', format: 'HH:mm' },
      timeZone: 'utc'
    })
  ])
}

main().catch(err => {
  console.error(err.message)
  process.exitCode = 1
})
