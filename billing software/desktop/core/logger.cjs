const fs = require('node:fs')
const path = require('node:path')

const MAX_LOG_BYTES = 5 * 1024 * 1024

function sanitizeLogText(value) {
  return String(value ?? '').replace(/[\r\n]+/g, ' | ')
}

function rotateIfNeeded(target) {
  try {
    if (!fs.existsSync(target)) return
    const stat = fs.statSync(target)
    if (stat.size >= MAX_LOG_BYTES) {
      const rotated = `${target}.1`
      try {
        if (fs.existsSync(rotated)) fs.unlinkSync(rotated)
      } catch {}
      fs.renameSync(target, rotated)
    }
  } catch {}
}

function createLogger(app) {
  const logFile = () => path.join(app.getPath('userData'), 'logs', 'patora.log')

  function log(message, error) {
    try {
      const target = logFile()
      fs.mkdirSync(path.dirname(target), { recursive: true })
      rotateIfNeeded(target)
      const safeMessage = sanitizeLogText(message)
      let errorPart = ''
      if (error !== undefined && error !== null) {
        const detail = error instanceof Error ? (error.stack || error.message) : String(error)
        errorPart = ` ${sanitizeLogText(detail)}`
      }
      fs.appendFileSync(target, `${new Date().toISOString()} ${safeMessage}${errorPart}\n`)
    } catch {}
  }

  return { log, logFile }
}

function installProcessLogging(app, log) {
  process.on('uncaughtException', error => log('process uncaughtException', error))
  process.on('unhandledRejection', error =>
    log('process unhandledRejection', error instanceof Error ? error : new Error(String(error)))
  )
  app.on('render-process-gone', (_event, _webContents, details) =>
    log(`renderer process gone reason=${details.reason} exitCode=${details.exitCode}`)
  )
  app.on('child-process-gone', (_event, details) =>
    log(`child process gone type=${details.type} reason=${details.reason} exitCode=${details.exitCode}`)
  )
}

module.exports = {
  createLogger,
  installProcessLogging,
  sanitizeLogText,
}
