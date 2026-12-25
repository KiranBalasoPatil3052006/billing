const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')

const CURRENT_SCHEMA_VERSION = 1
const DEFAULT_OFFLINE_GRACE_DAYS = 7

function getLicenseStatePath(userDataPath) {
  if (!userDataPath) throw new Error('userDataPath is required for license state.')
  return path.join(userDataPath, 'license-state.json')
}

function createDefaultState(deviceFingerprint = '', installationId = '') {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    deviceFingerprint,
    installationId,
    trialStartedAt: null,
    trialEndsAt: null,
    licenseKey: null,
    licenseKeyMasked: null,
    activatedAt: null,
    expiresAt: null,
    licenseStatus: 'UNINITIALIZED',
    subscriptionStatus: 'NONE',
    lastValidatedAt: null,
    lastValidationResult: null,
    offlineGraceUntil: null,
    cloudUserId: null,
    cloudLicenseId: null,
  }
}

function validateLicenseState(state) {
  if (!state || typeof state !== 'object') return false
  if (typeof state.schemaVersion !== 'number') return false
  if (typeof state.licenseStatus !== 'string') return false
  if (typeof state.subscriptionStatus !== 'string') return false
  return true
}

function loadLicenseState(userDataPath) {
  const filePath = getLicenseStatePath(userDataPath)
  if (!fs.existsSync(filePath)) {
    return createDefaultState()
  }

  let raw
  try {
    raw = fs.readFileSync(filePath, 'utf8')
  } catch (err) {
    if (err && err.code === 'ENOENT') return createDefaultState()
    // Do NOT quarantine valid files on transient EBUSY/EACCES I/O errors
    throw err
  }

  try {
    const parsed = JSON.parse(raw)
    if (validateLicenseState(parsed)) {
      return { ...createDefaultState(), ...parsed }
    }
    throw new Error('License state failed schema validation.')
  } catch {
    // Quarantine genuinely corrupt JSON / invalid schema files safely
    try {
      const corruptBackup = `${filePath}.corrupt.${Date.now()}`
      fs.renameSync(filePath, corruptBackup)
    } catch {}
    return createDefaultState()
  }
}

function saveLicenseState(userDataPath, state) {
  if (!userDataPath) throw new Error('userDataPath is required to save license state.')
  if (!validateLicenseState(state)) throw new Error('Cannot save invalid license state schema.')

  const filePath = getLicenseStatePath(userDataPath)
  const tmpPath = `${filePath}.tmp.${crypto.randomUUID()}`
  const payload = JSON.stringify(state, null, 2)

  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  try {
    fs.writeFileSync(tmpPath, payload, 'utf8')
    fs.renameSync(tmpPath, filePath)
  } catch (error) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath)
    } catch {}
    throw error
  }
  return state
}

function maskLicenseKey(key) {
  if (!key || typeof key !== 'string') return null
  const trimmed = key.trim().toUpperCase()
  if (trimmed.length <= 4) return '****'
  if (trimmed.length <= 8) return `${trimmed.slice(0, 2)}...${trimmed.slice(-2)}`
  return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}`
}

function recordSuccessfulValidation(state, validationResult, now = new Date()) {
  const validatedIso = now.toISOString()
  const graceMs = DEFAULT_OFFLINE_GRACE_DAYS * 24 * 60 * 60 * 1000
  const graceUntilIso = new Date(now.getTime() + graceMs).toISOString()

  return {
    ...state,
    lastValidatedAt: validatedIso,
    lastValidationResult: validationResult || null,
    offlineGraceUntil: graceUntilIso,
  }
}

function getOfflineGraceRemaining(state, now = new Date()) {
  if (!state || !state.offlineGraceUntil) return 0
  const graceTime = new Date(state.offlineGraceUntil).getTime()
  if (isNaN(graceTime)) return 0
  const remaining = graceTime - now.getTime()
  return remaining > 0 ? remaining : 0
}

function isWithinOfflineGracePeriod(state, now = new Date()) {
  if (!state || !state.offlineGraceUntil) return false
  const graceTime = new Date(state.offlineGraceUntil).getTime()
  if (isNaN(graceTime)) return false
  return now.getTime() <= graceTime
}

module.exports = {
  CURRENT_SCHEMA_VERSION,
  DEFAULT_OFFLINE_GRACE_DAYS,
  getLicenseStatePath,
  createDefaultState,
  validateLicenseState,
  loadLicenseState,
  saveLicenseState,
  maskLicenseKey,
  recordSuccessfulValidation,
  isWithinOfflineGracePeriod,
  getOfflineGraceRemaining,
}
