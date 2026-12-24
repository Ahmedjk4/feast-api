module.exports = function (statusCode, publicMessage) {
  return Object.assign(new Error(publicMessage), { statusCode, publicMessage })
}
