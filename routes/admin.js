const apiError = require('../utils/apiError')
const projects = require('../utils/projects')

module.exports = function (app, { auth, airtable }) {
  const organizer = [auth.configured, auth.requireUser, auth.requireAdmin]

  async function getProject(id) {
    const project = projects.recordId.test(id) && await airtable.getProject(id)
    if (!project) throw apiError(404, 'Project not found')
    return project
  }

  app.get('/api/admin/projects', organizer, async (req, res) => {
    const query = projects.paging(req.query)
    if (req.query.status !== undefined) {
      if (!projects.statuses.includes(req.query.status)) throw apiError(400, 'Invalid project status')
      query.filterByFormula = airtable.equals('Status', req.query.status)
    }
    const result = await airtable.listProjects(query)
    res.json({ projects: result.records.map(record => projects.present(record, true)), cursor: result.offset })
  })

  app.get('/api/admin/projects/:id', organizer, async (req, res) => {
    const project = await getProject(req.params.id)
    const ownerId = project.fields.Owner?.[0]
    const owner = ownerId && await airtable.getUser(ownerId)
    res.json({
      project: projects.present(project, true),
      submitter: owner ? auth.profile(owner, false) : null
    })
  })

  app.patch('/api/admin/projects/:id/review', organizer, async (req, res) => {
    const { status, feedback, approvedHours, hoursJustification, duplicateJustification, revision } = req.body || {}
    if (!['approved', 'changes_requested', 'rejected'].includes(status)) {
      throw apiError(400, 'Choose approved, changes_requested or rejected')
    }
    const note = projects.text(feedback, 'feedback', 4000, status === 'approved')

    const record = await projects.serialize(req.params.id, async () => {
      const current = await getProject(req.params.id)
      projects.checkRevision(current, revision)
      if (current.fields.Status !== 'submitted') {
        throw apiError(409, 'Only a submitted project can be reviewed')
      }

      const review = {
        Status: status,
        Feedback: note,
        Revision: revision + 1,
        'Reviewer ID': req.user.fields['Hack Club ID'],
        'Reviewed At': new Date().toISOString()
      }

      if (status === 'approved') {
        const ownerId = current.fields.Owner?.[0]
        const owner = ownerId && await airtable.getUser(ownerId)
        if (owner?.fields['YSWS Eligible'] !== true || owner?.fields['Verification Status'] !== 'verified') {
          throw apiError(422, 'The submitter must verify eligibility and sign in again before approval')
        }

        const approved = projects.hours(approvedHours, 'approvedHours')
        if (approved > current.fields['Claimed Hours']) {
          throw apiError(400, 'Approved hours cannot exceed claimed hours')
        }
        const duplicates = await airtable.listProjects({
          maxRecords: 1,
          filterByFormula: `AND(${airtable.equals('Status', 'approved')},${airtable.equals('Code URL', current.fields['Code URL'])})`
        })
        review['Approved Hours'] = approved
        review['Hours Justification'] = projects.text(hoursJustification, 'hoursJustification', 8000)
        review['Duplicate Justification'] = projects.text(
          duplicateJustification, 'duplicateJustification', 4000,
          !current.fields['Previous Project ID'] && !duplicates.records.length
        )
      }

      return airtable.updateProject(current.id, review)
    })
    res.json({ project: projects.present(record, true) })
  })
}
