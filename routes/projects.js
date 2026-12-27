const apiError = require('../utils/apiError')
const projects = require('../utils/projects')

const requestId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i

module.exports = function (app, { auth, airtable, hackatime }) {
  const member = [auth.configured, auth.requireUser]

  async function trackedTime(name, user) {
    if (name === undefined) return {}
    if (name === null) return { 'Hackatime Project': null, 'Tracked Hours': null }
    if (typeof name !== 'string' || !name.trim() || name.length > 500) {
      throw apiError(400, 'Choose a Hackatime project by name')
    }

    const available = await hackatime.listProjects(user)
    const selected = available.find(project => project.name === name)
    if (!selected) throw apiError(422, 'That project is not in your Hackatime account')

    return { 'Hackatime Project': selected.name, 'Tracked Hours': selected.hours }
  }

  async function getOwnedProject(id, user) {
    const project = projects.recordId.test(id) && await airtable.getProject(id)
    if (!project || !project.fields.Owner?.includes(user.id)) {
      throw apiError(404, 'Project not found')
    }
    return project
  }

  async function checkPrevious(fields, user, currentId) {
    const id = fields['Previous Project ID']
    if (!id) return
    if (id === currentId) throw apiError(400, 'Choose a different previous project')

    const previous = await getOwnedProject(id, user)
    if (previous.fields.Status !== 'approved') {
      throw apiError(400, 'The previous project must already be approved')
    }
  }

  app.get('/api/projects', member, async (req, res) => {
    const result = await airtable.listProjects({
      ...projects.paging(req.query),
      filterByFormula: airtable.equals('Owner ID', req.user.fields['Hack Club ID'])
    })
    res.json({ projects: result.records.map(record => projects.present(record)), cursor: result.offset })
  })

  app.post('/api/projects', member, async (req, res) => {
    const key = req.get('Idempotency-Key')
    if (!requestId.test(key)) throw apiError(400, 'Send a UUID in the Idempotency-Key header')

    const fields = projects.submission(req.body)
    const ownerId = req.user.fields['Hack Club ID']
    const submissionKey = `${ownerId}:${key.toLowerCase()}`
    const outcome = await projects.serialize(submissionKey, async () => {
      const { records } = await airtable.listProjects({
        maxRecords: 1,
        filterByFormula: airtable.equals('Submission Key', submissionKey)
      })
      if (records.length) return { project: records[0], status: 200 }

      await checkPrevious(fields, req.user)
      const project = await airtable.createProject({
        ...fields,
        ...(await trackedTime(req.body.hackatimeProject, req.user)),
        Program: 'Feast',
        Owner: [req.user.id],
        'Owner ID': ownerId,
        'Submission Key': submissionKey,
        Status: 'submitted',
        Revision: 1
      })
      return { project, status: 201 }
    })
    res.location(`/api/projects/${outcome.project.id}`)
    res.status(outcome.status).json({ project: projects.present(outcome.project) })
  })

  app.get('/api/projects/:id', member, async (req, res) => {
    const project = await getOwnedProject(req.params.id, req.user)
    res.json({ project: projects.present(project) })
  })

  app.put('/api/projects/:id', member, async (req, res) => {
    const fields = projects.submission(req.body)
    const project = await projects.serialize(req.params.id, async () => {
      const current = await getOwnedProject(req.params.id, req.user)
      projects.checkRevision(current, req.body.revision)
      if (!['submitted', 'changes_requested'].includes(current.fields.Status)) {
        throw apiError(409, 'This project already has a final review')
      }
      await checkPrevious(fields, req.user, current.id)

      return airtable.updateProject(current.id, {
        ...fields,
        ...(await trackedTime(req.body.hackatimeProject, req.user)),
        Status: 'submitted',
        Revision: req.body.revision + 1
      })
    })
    res.json({ project: projects.present(project) })
  })
}
