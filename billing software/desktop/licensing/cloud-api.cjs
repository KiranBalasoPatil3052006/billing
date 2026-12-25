const cloudConfig = require('./cloud-config.cjs')

function getDesktopVersion() {
  try {
    return require('../../package.json').version || '1.0.0'
  } catch {
    return '1.0.0'
  }
}

async function requestWithTimeout(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController()
  const timerId = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': `MuraliTradersDesktop/${getDesktopVersion()}`,
        ...(options.headers || {}),
      },
    })

    const contentType = response.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) {
      const text = await response.text()
      return {
        ok: false,
        status: response.status,
        error: 'INVALID_RESPONSE_FORMAT',
        message: text.slice(0, 200) || 'Response was not JSON',
      }
    }

    let data
    try {
      data = await response.json()
    } catch {
      return {
        ok: false,
        status: response.status,
        error: 'INVALID_RESPONSE_FORMAT',
        message: 'Response body contained invalid JSON',
      }
    }

    return {
      ok: response.ok,
      status: response.status,
      data,
    }
  } catch (error) {
    const isAbort = error?.name === 'AbortError' || String(error?.message || '').toLowerCase().includes('aborted')
    return {
      ok: false,
      status: 0,
      error: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
      message: isAbort ? `Request timed out after ${timeoutMs}ms` : error?.message || 'Network request failed',
    }
  } finally {
    clearTimeout(timerId)
  }
}

async function checkCloudStatus(timeoutMs = 10000) {
  const url = cloudConfig.getUrl('status')
  return requestWithTimeout(url, { method: 'GET' }, timeoutMs)
}

async function registerTrial(payload, timeoutMs = 15000) {
  const url = cloudConfig.getUrl('trial')
  return requestWithTimeout(
    url,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    timeoutMs
  )
}

async function activateLicense(payload, timeoutMs = 15000) {
  const url = cloudConfig.getUrl('activate')
  return requestWithTimeout(
    url,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    timeoutMs
  )
}

async function validateLicense(payload, timeoutMs = 15000) {
  const url = cloudConfig.getUrl('validate')
  return requestWithTimeout(
    url,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    timeoutMs
  )
}

async function sendHeartbeat(payload, timeoutMs = 15000) {
  const url = cloudConfig.getUrl('heartbeat')
  return requestWithTimeout(
    url,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    timeoutMs
  )
}

async function deactivateDevice(payload, timeoutMs = 15000) {
  const url = cloudConfig.getUrl('deactivate')
  return requestWithTimeout(
    url,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    timeoutMs
  )
}

module.exports = {
  checkCloudStatus,
  registerTrial,
  activateLicense,
  validateLicense,
  sendHeartbeat,
  deactivateDevice,
  requestWithTimeout,
}
