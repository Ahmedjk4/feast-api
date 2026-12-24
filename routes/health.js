module.exports = function (app, auth) {
  app.get(['/', '/api/health'], (req, res) => {
    res.json({ name: 'Feast', status: 'ok' })
  })

  app.get('/api/ready', (req, res) => {
    const configured = auth.isConfigured()
    res.status(configured ? 200 : 503).json({ name: 'Feast', configured })
  })
}
