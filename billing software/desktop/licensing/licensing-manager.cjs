const cloudApi = require('./cloud-api.cjs')
const deviceIdentity = require('./device-identity.cjs')
const licenseState = require('./license-state.cjs')
const licenseAccessPolicy = require('./license-access-policy.cjs')

const TERMINAL_LOCAL_STATUSES = [
  'ACTIVE',
  'TRIAL',
  'EXPIRED',
  'BLOCKED',
  'SUSPENDED',
  'REVOKED',
  'DEVICE_BLOCKED',
  'USER_SUSPENDED',
  'DEACTIVATED',
]

const REVOCATION_STATUS_MAP = {
  REVOKED: 'BLOCKED',
  LICENSE_REVOKED: 'BLOCKED',
  SUSPENDED: 'BLOCKED',
  USER_SUSPENDED: 'BLOCKED',
  BLOCKED: 'BLOCKED',
  DEVICE_BLOCKED: 'BLOCKED',
  DEACTIVATED: 'DEACTIVATED',
  EXPIRED: 'EXPIRED',
  LICENSE_EXPIRED: 'EXPIRED',
  TRIAL_EXPIRED: 'EXPIRED',
}

const activeOps = new Map()

function withLicenseLock(userDataPath, fn) {
  const previous = activeOps.get(userDataPath) || Promise.resolve()
  const next = previous.catch(() => {}).then(fn)
  activeOps.set(
    userDataPath,
    next.finally(() => {
      if (activeOps.get(userDataPath) === next) {
        activeOps.delete(userDataPath)
      }
    })
  )
  return next
}

function normalizeServerStatus(rawStatus) {
  const upper = String(rawStatus || '').toUpperCase()
  if (!upper) return 'ACTIVE'
  if (REVOCATION_STATUS_MAP[upper]) return REVOCATION_STATUS_MAP[upper]
  return upper
}

function calculateDaysRemaining(expiresAtIso, now = new Date()) {
  if (!expiresAtIso) return 0
  const exp = new Date(expiresAtIso).getTime()
  if (isNaN(exp)) return 0
  const diff = exp - now.getTime()
  return diff > 0 ? Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24))) : 0
}

function normalizeActivationKey(input) {
  if (typeof input !== 'string') return ''
  let cleaned = input.toUpperCase().trim().replace(/[^A-Z0-9]/g, '')
  if (cleaned.startsWith('MT')) {
    cleaned = cleaned.slice(2)
  }
  const parts = []
  for (let i = 0; i < cleaned.length && i < 16; i += 4) {
    parts.push(cleaned.slice(i, i + 4))
  }
  if (parts.length === 0) return 'MT-'
  return 'MT-' + parts.join('-')
}

function isValidActivationKeyFormat(key) {
  if (typeof key !== 'string') return false
  const trimmed = key.trim().toUpperCase()
  return /^MT-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(trimmed)
}

function sanitizeCloudError(errCode, defaultMessage) {
  if (!errCode) return defaultMessage || 'An unexpected activation error occurred.'
  switch (String(errCode).toUpperCase()) {
    case 'INVALID_KEY_FORMAT':
      return 'The activation key format is invalid.'
    case 'INVALID_LICENSE_KEY':
    case 'INVALID_KEY':
      return 'This activation key could not be found.'
    case 'LICENSE_EXPIRED':
    case 'TRIAL_EXPIRED':
    case 'EXPIRED':
      return 'This license has expired. Please renew your subscription.'
    case 'DEVICE_LIMIT_REACHED':
      return 'This license has reached its maximum device limit.'
    case 'LICENSE_REVOKED':
    case 'REVOKED':
    case 'SUSPENDED':
    case 'BLOCKED':
    case 'DEVICE_BLOCKED':
    case 'USER_SUSPENDED':
      return 'This license has been blocked. Please contact support.'
    case 'DEACTIVATED':
      return 'This device has been deactivated. Activate this device to restore full access.'
    case 'TIMEOUT':
    case 'NETWORK_ERROR':
      return 'Unable to contact the licensing server. Please check your internet connection and try again.'
    default:
      return defaultMessage || 'Unable to complete license activation. Please try again.'
  }
}

async function initializeLicenseState({ app, userDataPath, logger = console.log }) {
  if (!userDataPath) throw new Error('userDataPath is required for licensing manager.')

  return withLicenseLock(userDataPath, async () => {
    try {
      let state = licenseState.loadLicenseState(userDataPath)
      const fingerprint = deviceIdentity.getDeviceFingerprint(userDataPath)
      const installationId = deviceIdentity.getInstallationId(userDataPath)

      state.deviceFingerprint = fingerprint
      state.installationId = installationId

      // 1. If a trial, paid license, or revoked/deactivated state exists locally, keep it (never auto-create a fresh trial!)
      if (
        state.licenseKey ||
        state.trialStartedAt ||
        TERMINAL_LOCAL_STATUSES.includes(String(state.licenseStatus || '').toUpperCase())
      ) {
        state = licenseState.saveLicenseState(userDataPath, state)
        logger(`LOCAL_LICENSE_STATE_LOADED status=${state.licenseStatus} trialEndsAt=${state.trialEndsAt || 'none'}`)
        return state
      }

      // 2. First launch — attempt trial registration with Cloud API
      const statusRes = await cloudApi.checkCloudStatus()
      if (!statusRes.ok) {
        logger(`CLOUD_OFFLINE reason=${statusRes.error || 'unreachable'}`)
        state.licenseStatus = 'PENDING'
        state = licenseState.saveLicenseState(userDataPath, state)
        return state
      }

      const metadata = deviceIdentity.getDeviceMetadata(app, userDataPath)
      const trialRes = await cloudApi.registerTrial(metadata)

      if (trialRes.ok && trialRes.data && trialRes.data.success) {
        const data = trialRes.data
        const now = new Date()
        const normalizedStatus = normalizeServerStatus(data.status || 'ACTIVE')

        state.licenseKey = data.licenseKey || null
        state.licenseKeyMasked = data.licenseKey ? licenseState.maskLicenseKey(data.licenseKey) : null
        state.trialStartedAt = now.toISOString()
        state.trialEndsAt = data.expiresAt || new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000).toISOString()
        state.expiresAt = state.trialEndsAt
        state.cloudUserId = data.userId || null
        state.cloudLicenseId = data.deviceId || null
        state.licenseStatus = normalizedStatus === 'TRIAL' ? 'ACTIVE' : normalizedStatus
        state.subscriptionStatus = 'TRIAL'

        state = licenseState.recordSuccessfulValidation(state, data, now)
        state = licenseState.saveLicenseState(userDataPath, state)
        logger(
          `TRIAL_REGISTERED key=${state.licenseKeyMasked || 'none'} status=${state.licenseStatus} daysRemaining=${data.remainingDays ?? 10}`
        )
      } else {
        logger(
          `CLOUD_LICENSE_INITIALIZATION_PENDING reason=${trialRes.data?.error || trialRes.error || 'registration_deferred'}`
        )
        state.licenseStatus = 'PENDING'
        state = licenseState.saveLicenseState(userDataPath, state)
      }

      logger('CLOUD_LICENSE_INITIALIZED')
      return state
    } catch (error) {
      logger(`licensing initialization warning: ${error.message}`)
      const fallback = licenseState.createDefaultState()
      fallback.licenseStatus = 'PENDING'
      return fallback
    }
  })
}

async function activateLicenseKey({ app, userDataPath, activationKey, logger = console.log }) {
  if (!userDataPath) throw new Error('userDataPath is required for license activation.')

  const keyFormatted = String(activationKey || '').trim().toUpperCase()
  if (!isValidActivationKeyFormat(keyFormatted)) {
    return {
      success: false,
      error: sanitizeCloudError('INVALID_KEY_FORMAT'),
      code: 'INVALID_KEY_FORMAT',
    }
  }

  return withLicenseLock(userDataPath, async () => {
    let state = licenseState.loadLicenseState(userDataPath)
    const metadata = deviceIdentity.getDeviceMetadata(app, userDataPath)

    const payload = {
      activationKey: keyFormatted,
      deviceFingerprint: metadata.deviceFingerprint,
      deviceName: metadata.deviceName,
      osName: metadata.osName,
      osVersion: metadata.osVersion,
      appVersion: metadata.appVersion,
    }

    logger(`ACTIVATION_ATTEMPT key=${licenseState.maskLicenseKey(keyFormatted)} device=${metadata.deviceFingerprint}`)

    const res = await cloudApi.activateLicense(payload)

    if (!res.ok) {
      const code = res.data?.error || res.error || 'NETWORK_ERROR'
      const msg = sanitizeCloudError(code, res.data?.message)
      logger(`ACTIVATION_FAILED status=${res.status} code=${code} msg=${msg}`)
      return {
        success: false,
        offline: res.status === 0,
        error: msg,
        code,
      }
    }

    if (res.data && res.data.success) {
      const data = res.data
      const now = new Date()
      const normalizedStatus = normalizeServerStatus(data.status || 'ACTIVE')

      if (normalizedStatus !== 'ACTIVE' && normalizedStatus !== 'TRIAL') {
        const msg = sanitizeCloudError(normalizedStatus, data.message)
        logger(`ACTIVATION_NON_ACTIVE status=${normalizedStatus}`)
        return {
          success: false,
          error: msg,
          code: normalizedStatus,
        }
      }

      const licenseType = String(data.licenseType || 'YEARLY').toUpperCase()
      state.licenseKey = keyFormatted
      state.licenseKeyMasked = licenseState.maskLicenseKey(keyFormatted)
      state.activatedAt = now.toISOString()
      state.expiresAt = data.expiresAt || null
      state.licenseStatus = normalizedStatus === 'TRIAL' ? 'ACTIVE' : normalizedStatus
      state.subscriptionStatus = licenseType
      if (licenseType !== 'TRIAL') {
        state.trialEndsAt = null
      }
      state.cloudUserId = data.userId || state.cloudUserId
      state.cloudLicenseId = data.deviceId || state.cloudLicenseId

      state = licenseState.recordSuccessfulValidation(state, data, now)
      state = licenseState.saveLicenseState(userDataPath, state)

      logger(`ACTIVATION_SUCCESS status=${state.licenseStatus} plan=${state.subscriptionStatus}`)

      return {
        success: true,
        message: 'Software activated successfully.',
        state: getStatusSummary({ app, userDataPath, cloudReachable: true }),
      }
    }

    const code = res.data?.error || 'ACTIVATION_REJECTED'
    const msg = sanitizeCloudError(code, res.data?.message)
    logger(`ACTIVATION_REJECTED code=${code}`)
    return {
      success: false,
      error: msg,
      code,
    }
  })
}

async function refreshLicenseStatus({ app, userDataPath, logger = console.log }) {
  if (!userDataPath) throw new Error('userDataPath is required for license refresh.')

  return withLicenseLock(userDataPath, async () => {
    let state = licenseState.loadLicenseState(userDataPath)
    const keyToValidate = state.licenseKey
    const fingerprint = deviceIdentity.getDeviceFingerprint(userDataPath)

    if (!keyToValidate) {
      return {
        success: false,
        error: 'No product activation key or trial license found on this computer.',
        code: 'NO_LICENSE_KEY',
      }
    }

    logger(`REFRESH_ATTEMPT key=${licenseState.maskLicenseKey(keyToValidate)}`)

    const res = await cloudApi.validateLicense({
      licenseKey: keyToValidate,
      deviceFingerprint: fingerprint,
      appVersion: deviceIdentity.getAppVersion(app),
    })

    // Only status === 0 (network error / timeout) represents offline mode.
    if (res.status === 0) {
      logger(`REFRESH_OFFLINE error=${res.error}`)
      return {
        success: false,
        offline: true,
        error: 'Unable to contact the licensing server. Your locally cached license status is currently being used.',
        code: res.error || 'OFFLINE',
        state: getStatusSummary({ app, userDataPath, cloudReachable: false }),
      }
    }

    if (!res.ok) {
      const serverCode = String(res.data?.status || res.data?.error || `HTTP_${res.status}`).toUpperCase()
      const mappedStatus = REVOCATION_STATUS_MAP[serverCode]
      if (mappedStatus) {
        state.licenseStatus = mappedStatus
        state = licenseState.saveLicenseState(userDataPath, state)
      }
      const msg = sanitizeCloudError(serverCode, res.data?.reason || res.data?.message)
      logger(`REFRESH_HTTP_ERROR status=${res.status} code=${serverCode}`)
      return {
        success: false,
        offline: false,
        error: msg,
        code: serverCode,
        state: getStatusSummary({ app, userDataPath, cloudReachable: true }),
      }
    }

    const data = res.data
    const now = new Date()

    if (data && data.valid) {
      const nextStatus = normalizeServerStatus(data.status || 'ACTIVE')
      state.licenseStatus = nextStatus === 'TRIAL' ? 'ACTIVE' : nextStatus
      if (data.licenseType) {
        state.subscriptionStatus = String(data.licenseType).toUpperCase()
        if (state.subscriptionStatus !== 'TRIAL') {
          state.trialEndsAt = null
        }
      }
      if ('expiresAt' in data) {
        state.expiresAt = data.expiresAt || null
      }
      if (data.userId) state.cloudUserId = data.userId
      if (data.deviceId) state.cloudLicenseId = data.deviceId
      state = licenseState.recordSuccessfulValidation(state, data, now)
      state = licenseState.saveLicenseState(userDataPath, state)

      logger(`REFRESH_SUCCESS status=${state.licenseStatus}`)

      return {
        success: true,
        message: 'License status updated successfully.',
        state: getStatusSummary({ app, userDataPath, cloudReachable: true }),
      }
    }

    const rawStatus = String(data?.status || data?.error || 'INVALID').toUpperCase()
    const mappedStatus = REVOCATION_STATUS_MAP[rawStatus]
    const msg = sanitizeCloudError(rawStatus, data?.reason || data?.message)

    if (mappedStatus) {
      state.licenseStatus = mappedStatus
      state = licenseState.saveLicenseState(userDataPath, state)
    }

    logger(`REFRESH_FAILED status=${rawStatus} reason=${msg}`)

    return {
      success: false,
      offline: false,
      error: msg,
      code: rawStatus,
      state: getStatusSummary({ app, userDataPath, cloudReachable: true }),
    }
  })
}

function getAccessPolicy({ app, userDataPath, cloudReachable = undefined, now = new Date() }) {
  if (!userDataPath) return licenseAccessPolicy.resolveLicenseAccess(null, now)
  const state = licenseState.loadLicenseState(userDataPath)
  const policyState = cloudReachable === undefined ? state : { ...state, cloudReachable }
  return licenseAccessPolicy.resolveLicenseAccess(policyState, now)
}

function getStatusSummary({ app, userDataPath, cloudReachable = undefined, now = new Date() }) {
  if (!userDataPath) return { initialized: false, mode: 'NONE', status: 'UNINITIALIZED' }

  const state = licenseState.loadLicenseState(userDataPath)
  const daysRemaining = calculateDaysRemaining(state.expiresAt || state.trialEndsAt, now)
  const graceRemainingMs = licenseState.getOfflineGraceRemaining(state, now)
  const graceRemainingDays = Math.ceil(graceRemainingMs / (1000 * 60 * 60 * 24))
  const policyState = cloudReachable === undefined ? state : { ...state, cloudReachable }
  const accessPolicy = licenseAccessPolicy.resolveLicenseAccess(policyState, now)

  return {
    initialized: state.licenseStatus !== 'UNINITIALIZED',
    mode: state.subscriptionStatus || 'NONE',
    status: state.licenseStatus || 'UNINITIALIZED',
    licenseKey: state.licenseKey || null,
    maskedLicenseKey: state.licenseKeyMasked || (state.licenseKey ? licenseState.maskLicenseKey(state.licenseKey) : null),
    trialEndsAt: state.trialEndsAt,
    activatedAt: state.activatedAt || null,
    expiresAt: state.expiresAt || state.trialEndsAt || null,
    daysRemaining,
    cloudReachable: cloudReachable ?? true,
    offlineGraceUntil: state.offlineGraceUntil,
    offlineGraceRemainingDays: graceRemainingDays,
    isWithinGrace: licenseState.isWithinOfflineGracePeriod(state, now),
    lastValidatedAt: state.lastValidatedAt || null,
    deviceFingerprint: state.deviceFingerprint || null,
    accessPolicy,
  }
}

module.exports = {
  REVOCATION_STATUS_MAP,
  calculateDaysRemaining,
  normalizeActivationKey,
  isValidActivationKeyFormat,
  sanitizeCloudError,
  initializeLicenseState,
  activateLicenseKey,
  refreshLicenseStatus,
  getAccessPolicy,
  getStatusSummary,
}
