module.exports = function (app, settings) {
  app.get(['/', '/api/health'], (req, res) => {
    res.json({ name: 'Feast', status: 'ok' })
  })

  app.get('/api/ready', (req, res) => {
    const configured = Boolean(settings.baseId && settings.airtablePat &&
      settings.sessionSecret.length >= 32 && settings.clientId && settings.clientSecret)
    res.status(configured ? 200 : 503).json({ name: 'Feast', configured })
  })
}
