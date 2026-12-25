const cloudApi = require('./cloud-api.cjs')
const deviceIdentity = require('./device-identity.cjs')
const licenseState = require('./license-state.cjs')
const { REVOCATION_STATUS_MAP } = require('./licensing-manager.cjs')

const DEFAULT_HEARTBEAT_INTERVAL_MS = 15 * 60 * 1000 // 15 minutes
const DEFAULT_ONLINE_THRESHOLD_MS = 30 * 60 * 1000 // 30 minutes

let internalState = {
  running: false,
  generation: 0,
  timerId: null,
  initialTimerId: null,
  lastAttemptAt: null,
  lastSuccessAt: null,
  consecutiveFailures: 0,
  lastError: null,
  isRequestPending: false,
  intervalMs: DEFAULT_HEARTBEAT_INTERVAL_MS,
}

function isDeviceOnline(lastSuccessAtIso, thresholdMs = DEFAULT_ONLINE_THRESHOLD_MS) {
  if (!lastSuccessAtIso) return false
  const time = new Date(lastSuccessAtIso).getTime()
  if (isNaN(time)) return false
  return Date.now() - time <= thresholdMs
}

function getHeartbeatStatus() {
  const hasAttempted = Boolean(internalState.lastAttemptAt)
  const cloudReachable =
    internalState.lastError === 'NO_LICENSE_KEY'
      ? undefined
      : hasAttempted
        ? internalState.consecutiveFailures === 0 && Boolean(internalState.lastSuccessAt)
        : undefined
  return {
    enabled: true,
    running: internalState.running,
    intervalMs: internalState.intervalMs,
    lastAttemptAt: internalState.lastAttemptAt,
    lastSuccessAt: internalState.lastSuccessAt,
    cloudReachable: cloudReachable ?? false,
    hasCloudCheck: cloudReachable !== undefined,
    consecutiveFailures: internalState.consecutiveFailures,
    lastError: internalState.lastError,
    isOnline: isDeviceOnline(internalState.lastSuccessAt),
  }
}

function applyHeartbeatServerStatus(userDataPath, stateData, rawStatus, logger) {
  const code = String(rawStatus || '').toUpperCase()
  const mappedStatus = REVOCATION_STATUS_MAP[code]
  if (!mappedStatus) return false
  const updated = { ...stateData, licenseStatus: mappedStatus }
  licenseState.saveLicenseState(userDataPath, updated)
  logger(`HEARTBEAT_STATUS_APPLIED serverStatus=${code} localStatus=${mappedStatus}`)
  return true
}

async function sendHeartbeat({ app, userDataPath, logger = console.log }) {
  if (internalState.isRequestPending) {
    logger('HEARTBEAT_SKIPPED reason=REQUEST_IN_PROGRESS')
    return { success: false, reason: 'REQUEST_IN_PROGRESS' }
  }

  const gen = internalState.generation
  internalState.isRequestPending = true
  internalState.lastAttemptAt = new Date().toISOString()

  try {
    const stateData = licenseState.loadLicenseState(userDataPath)
    const fingerprint = deviceIdentity.getDeviceFingerprint(userDataPath)
    const appVersion = deviceIdentity.getAppVersion(app)

    if (!stateData || !stateData.licenseKey) {
      // Do NOT increment consecutiveFailures for a pending/unlicensed installation
      internalState.lastError = 'NO_LICENSE_KEY'
      logger('HEARTBEAT_SKIPPED reason=NO_LICENSE_KEY')
      return { success: false, skipped: true, error: 'NO_LICENSE_KEY' }
    }

    // Minimal privacy-safe telemetry payload — strictly NO business data
    const payload = {
      licenseKey: stateData.licenseKey,
      deviceFingerprint: fingerprint,
      appVersion,
    }

    logger(`HEARTBEAT_ATTEMPT key=${licenseState.maskLicenseKey(stateData.licenseKey)} device=${fingerprint}`)

    const res = await cloudApi.sendHeartbeat(payload, 15000)

    if (res.ok && res.data && res.data.success) {
      const now = new Date()
      internalState.lastSuccessAt = now.toISOString()
      internalState.consecutiveFailures = 0
      internalState.lastError = null

      const serverStatus = res.data.status || res.data.authorization || 'OK'
      const applied = applyHeartbeatServerStatus(userDataPath, stateData, serverStatus, logger)
      if (!applied && res.data.valid === false) {
        licenseState.saveLicenseState(userDataPath, { ...stateData, licenseStatus: 'BLOCKED' })
        logger(`HEARTBEAT_STATUS_APPLIED serverStatus=${serverStatus} valid=false localStatus=BLOCKED`)
      }
      const revoked = applied || res.data.valid === false

      if (!revoked) {
        const refreshedState = licenseState.recordSuccessfulValidation(stateData, res.data, now)
        licenseState.saveLicenseState(userDataPath, refreshedState)
      }

      logger(`HEARTBEAT_SUCCESS status=${serverStatus}`)
      return {
        success: true,
        revoked,
        status: serverStatus,
        response: res.data,
      }
    }

    // If server explicitly responded with 4xx revocation/expiry status, apply locally
    if (res.status >= 400 && res.status < 500) {
      const serverCode = res.data?.status || res.data?.code || res.data?.error || ''
      const revoked = applyHeartbeatServerStatus(userDataPath, stateData, serverCode, logger)
      if (revoked) {
        internalState.lastSuccessAt = new Date().toISOString()
        internalState.consecutiveFailures = 0
        internalState.lastError = String(serverCode).toUpperCase()
        return { success: false, revoked: true, error: internalState.lastError }
      }
    }

    internalState.consecutiveFailures++
    const code = res.error || (res.data && res.data.error) || 'HEARTBEAT_FAILED'
    internalState.lastError = code
    logger(`HEARTBEAT_FAILED status=${res.status} error=${code}`)
    return {
      success: false,
      error: code,
    }
  } catch (error) {
    internalState.consecutiveFailures++
    internalState.lastError = error.message || 'UNEXPECTED_ERROR'
    logger(`HEARTBEAT_EXCEPTION error=${internalState.lastError}`)
    return {
      success: false,
      error: internalState.lastError,
    }
  } finally {
    if (internalState.generation === gen) {
      internalState.isRequestPending = false
    }
  }
}

function startHeartbeat({
  app,
  userDataPath,
  logger = console.log,
  intervalMs = DEFAULT_HEARTBEAT_INTERVAL_MS,
  initialDelayMs = 2000,
}) {
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) {
    throw new Error('Heartbeat intervalMs must be a positive finite number.')
  }
  if (internalState.running) {
    logger('HEARTBEAT_MANAGER_ALREADY_RUNNING')
    return getHeartbeatStatus()
  }

  internalState.running = true
  internalState.intervalMs = intervalMs

  if (initialDelayMs >= 0) {
    internalState.initialTimerId = setTimeout(() => {
      internalState.initialTimerId = null
      if (internalState.running) {
        sendHeartbeat({ app, userDataPath, logger }).catch(err => {
          logger(`initial heartbeat error: ${err.message}`)
        })
      }
    }, initialDelayMs)
    internalState.initialTimerId.unref?.()
  }

  internalState.timerId = setInterval(() => {
    if (internalState.running) {
      sendHeartbeat({ app, userDataPath, logger }).catch(err => {
        logger(`recurring heartbeat error: ${err.message}`)
      })
    }
  }, intervalMs)
  internalState.timerId.unref?.()

  logger(`HEARTBEAT_MANAGER_STARTED intervalMs=${intervalMs} initialDelayMs=${initialDelayMs}`)
  return getHeartbeatStatus()
}

function stopHeartbeat() {
  if (internalState.initialTimerId) {
    clearTimeout(internalState.initialTimerId)
    internalState.initialTimerId = null
  }
  if (internalState.timerId) {
    clearInterval(internalState.timerId)
    internalState.timerId = null
  }
  internalState.running = false
  internalState.generation += 1
  internalState.isRequestPending = false
  return getHeartbeatStatus()
}

function resetInternalStateForTesting() {
  stopHeartbeat()
  internalState = {
    running: false,
    generation: 0,
    timerId: null,
    initialTimerId: null,
    lastAttemptAt: null,
    lastSuccessAt: null,
    consecutiveFailures: 0,
    lastError: null,
    isRequestPending: false,
    intervalMs: DEFAULT_HEARTBEAT_INTERVAL_MS,
  }
}

module.exports = {
  DEFAULT_HEARTBEAT_INTERVAL_MS,
  DEFAULT_ONLINE_THRESHOLD_MS,
  isDeviceOnline,
  getHeartbeatStatus,
  sendHeartbeat,
  startHeartbeat,
  stopHeartbeat,
  resetInternalStateForTesting,
}
