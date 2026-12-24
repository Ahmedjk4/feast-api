module.exports = function (app, settings) {
  app.get(['/', '/api/health'], (req, res) => {
    res.json({ name: 'Feast', status: 'ok' })
  })
}
