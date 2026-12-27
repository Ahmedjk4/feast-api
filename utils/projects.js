const apiError = require('./apiError')

const statuses = ['submitted', 'changes_requested', 'approved', 'rejected']
const recordId = /^rec[A-Za-z0-9]{14}$/
const edits = new Map()

function text(value, name, max, optional = false) {
  if (optional && (value == null || value === '')) return null
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
    throw apiError(400, `${name} must contain between 1 and ${max} characters`)
  }
  return value.trim()
}

function url(value, name) {
  const input = text(value, name, 2048)
  const parsed = URL.canParse(input) && new URL(input)
  if (!parsed || parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    throw apiError(400, `${name} must be an HTTPS URL`)
  }
  return parsed.href
}

function hours(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 100000 ||
    Math.abs(value * 100 - Math.round(value * 100)) > 0.00000001) {
    throw apiError(400, `${name} must be positive with at most two decimal places`)
  }
  return value
}

function submission(body = {}) {
  const screenshot = url(body.screenshotUrl, 'screenshotUrl')
  if (/\.(gif|mp4|webm|mov)$/i.test(new URL(screenshot).pathname)) {
    throw apiError(400, 'screenshotUrl must point to a still image')
  }
  if (body.previousProjectId != null && !recordId.test(body.previousProjectId)) {
    throw apiError(400, 'previousProjectId must be a Feast project ID')
  }

  return {
    Title: text(body.title, 'title', 120),
    Description: text(body.description, 'description', 5000),
    'Code URL': url(body.codeUrl, 'codeUrl'),
    'Playable URL': url(body.playableUrl, 'playableUrl'),
    'Screenshot URL': screenshot,
    'Claimed Hours': hours(body.claimedHours, 'claimedHours'),
    'Time Evidence': text(body.timeEvidence, 'timeEvidence', 4000),
    'Previous Project ID': body.previousProjectId || null
  }
}

function present(record, isAdmin = false) {
  const fields = record.fields
  const project = {
    id: record.id,
    program: fields.Program,
    title: fields.Title,
    description: fields.Description,
    codeUrl: fields['Code URL'],
    playableUrl: fields['Playable URL'],
    screenshotUrl: fields['Screenshot URL'],
    claimedHours: fields['Claimed Hours'],
    timeEvidence: fields['Time Evidence'],
    hackatimeProject: fields['Hackatime Project'] || null,
    trackedHours: fields['Tracked Hours'] ?? null,
    previousProjectId: fields['Previous Project ID'] || null,
    status: fields.Status,
    revision: fields.Revision || 1,
    approvedHours: fields['Approved Hours'] ?? null,
    feedback: fields.Feedback || null,
    submittedAt: record.createdTime,
    reviewedAt: fields['Reviewed At'] || null
  }

  if (isAdmin) {
    project.ownerId = fields['Owner ID']
    project.reviewerId = fields['Reviewer ID'] || null
    project.hoursJustification = fields['Hours Justification'] || null
    project.duplicateJustification = fields['Duplicate Justification'] || null
  }
  return project
}

async function serialize(key, operation) {
  const previous = edits.get(key) || Promise.resolve()
  const pending = previous.catch(() => {}).then(operation)
  edits.set(key, pending)
  try {
    return await pending
  } finally {
    if (edits.get(key) === pending) edits.delete(key)
  }
}

function checkRevision(record, revision) {
  if (!Number.isInteger(revision) || revision < 1) {
    throw apiError(400, 'Send the current project revision')
  }
  if (revision !== (record.fields.Revision || 1)) {
    throw apiError(409, 'The project changed. Reload it and try again.')
  }
}

function paging(query) {
  const options = { pageSize: 25, 'sort[0][field]': 'Title', 'sort[0][direction]': 'asc' }
  if (query.cursor !== undefined) options.offset = text(query.cursor, 'cursor', 1024)
  return options
}

module.exports = { statuses, recordId, text, hours, submission, present, serialize, checkRevision, paging }
