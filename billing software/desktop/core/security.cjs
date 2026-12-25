const path = require('node:path')
const { pathToFileURL } = require('node:url')

const DEV_ORIGINS = new Set(['http://127.0.0.1:8443', 'http://localhost:8443'])
let configuredPackagedEntryUrl = null
let configuredIsPackaged = false

function configureSecurity({ isPackaged = false, rendererEntryPath = null } = {}) {
  configuredIsPackaged = Boolean(isPackaged)
  configuredPackagedEntryUrl = rendererEntryPath
    ? pathToFileURL(path.resolve(rendererEntryPath)).href
    : null
}

function stripUrlHashAndQuery(rawUrl) {
  try {
    const parsed = new URL(rawUrl)
    parsed.hash = ''
    parsed.search = ''
    return parsed.href
  } catch {
    return ''
  }
}

function isAllowedRendererUrl(rawUrl, options = {}) {
  if (typeof rawUrl !== 'string' || !rawUrl) return false
  let parsed
  try {
    parsed = new URL(rawUrl)
  } catch {
    return false
  }

  const isPackaged = options.isPackaged ?? configuredIsPackaged
  const entryUrl = options.rendererEntryUrl ?? configuredPackagedEntryUrl

  if (parsed.protocol === 'file:') {
    if (!entryUrl) return !isPackaged
    return stripUrlHashAndQuery(parsed.href).toLowerCase() === stripUrlHashAndQuery(entryUrl).toLowerCase()
  }

  if (isPackaged) return false

  if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
    if (DEV_ORIGINS.has(parsed.origin)) return true
    if (
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') &&
      /^\d+$/.test(parsed.port || '')
    ) {
      return process.env.PATORA_ALLOW_DEV_PORTS === '1'
    }
  }

  return false
}

function isTrustedSender(event, options = {}) {
  if (!event || typeof event !== 'object') return false
  if (event.sender && event.sender.mainFrame && event.senderFrame && event.senderFrame !== event.sender.mainFrame) {
    return false
  }
  const url = event.senderFrame?.url || ''
  return isAllowedRendererUrl(url, options)
}

function assertTrustedSender(event, options = {}) {
  if (!isTrustedSender(event, options)) {
    throw new Error('Untrusted renderer.')
  }
}

module.exports = {
  configureSecurity,
  isAllowedRendererUrl,
  isTrustedSender,
  assertTrustedSender,
}
