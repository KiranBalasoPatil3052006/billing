const DEFAULT_CLOUD_URL = 'https://murali-traders-cloud-dashboard.vercel.app'

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]'])

function normalizeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return DEFAULT_CLOUD_URL
  return rawUrl.trim().replace(/\/+$/, '')
}

function getBaseUrl() {
  return normalizeUrl(process.env.PATORA_CLOUD_URL || DEFAULT_CLOUD_URL)
}

function validateConfig(url = getBaseUrl(), options = {}) {
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    throw new Error(`Invalid cloud API URL: ${String(url)}`)
  }

  const isPackaged = options.isPackaged ?? (process.env.NODE_ENV === 'production' && process.env.PATORA_SMOKE !== '1')
  const isLoopback = LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())

  if (parsed.protocol === 'https:') {
    return true
  }

  if (parsed.protocol === 'http:' && isLoopback && !isPackaged) {
    return true
  }

  throw new Error(`Insecure cloud API protocol. Production Cloud API must use HTTPS: ${parsed.origin}`)
}

const endpoints = Object.freeze({
  status: '/api/desktop/status',
  trial: '/api/desktop/trial',
  activate: '/api/desktop/activate',
  validate: '/api/desktop/validate',
  heartbeat: '/api/desktop/heartbeat',
  deactivate: '/api/desktop/deactivate',
})

function getUrl(endpointKey, options = {}) {
  const endpointPath = endpoints[endpointKey]
  if (!endpointPath) throw new Error(`Unknown cloud API endpoint key: ${endpointKey}`)
  const baseUrl = getBaseUrl()
  validateConfig(baseUrl, options)
  return `${baseUrl}${endpointPath}`
}

module.exports = {
  DEFAULT_CLOUD_URL,
  get baseUrl() {
    return getBaseUrl()
  },
  getBaseUrl,
  endpoints,
  getUrl,
  validateConfig,
  normalizeUrl,
}
