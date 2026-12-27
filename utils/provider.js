const apiError = require('./apiError')

module.exports = function (fetcher) {
  return async function request(url, options, provider) {
    try {
      const response = await fetcher(url, {
        ...options,
        redirect: 'error',
        signal: AbortSignal.timeout(10000)
      })

      if (!response.ok) {
        if (options.unauthorizedMessage && [401, 403].includes(response.status)) {
          throw apiError(409, options.unauthorizedMessage)
        }
        console.error(`${provider} responded with HTTP ${response.status}`)
        if (response.status === 429) throw apiError(503, `${provider} is busy. Try again shortly.`)
        if (response.status === 404 && options.allowMissing) return null
        throw apiError(502, `${provider} request failed`)
      }

      return await response.json()
    } catch (err) {
      if (err.publicMessage) throw err
      throw apiError(502, `Could not reach ${provider}`)
    }
  }
}
