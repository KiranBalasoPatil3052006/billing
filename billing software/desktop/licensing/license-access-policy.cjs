const {
  DEFAULT_OFFLINE_GRACE_DAYS,
  isWithinOfflineGracePeriod,
  getOfflineGraceRemaining,
} = require('./license-state.cjs')

const BLOCKED_STATUSES = new Set(['BLOCKED', 'SUSPENDED', 'REVOKED', 'DEVICE_BLOCKED', 'USER_SUSPENDED'])

function calculateDaysRemaining(expiresAtIso, now = new Date()) {
  if (!expiresAtIso) return 0
  const exp = new Date(expiresAtIso).getTime()
  if (isNaN(exp)) return 0
  const diff = exp - now.getTime()
  return diff > 0 ? Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24))) : 0
}

function getGraceDays(state, now = new Date()) {
  return Math.ceil(getOfflineGraceRemaining(state, now) / (1000 * 60 * 60 * 24))
}

function resolveLicenseAccess(state, now = new Date()) {
  if (!state || typeof state !== 'object') {
    return {
      accessState: 'ERROR_SAFE',
      isLimitedAccess: false,
      canPerformWriteOperation: true,
      restrictionReason: null,
      bannerMessage: 'License verification encountered an issue. Your data remains safe.',
      bannerType: 'warning',
      offlineGraceRemainingDays: 0,
      daysRemaining: 0,
    }
  }

  const status = String(state.licenseStatus || 'UNINITIALIZED').toUpperCase()
  const mode = String(state.subscriptionStatus || 'NONE').toUpperCase()

  // 1. BLOCKED / SUSPENDED / REVOKED / DEVICE_BLOCKED / USER_SUSPENDED
  if (BLOCKED_STATUSES.has(status)) {
    return {
      accessState: 'BLOCKED',
      isLimitedAccess: true,
      canPerformWriteOperation: false,
      restrictionReason:
        'This software license has been remotely blocked. Please contact your administrator or software provider.',
      bannerMessage: 'License Blocked — Contact support or software administrator.',
      bannerType: 'error',
      offlineGraceRemainingDays: 0,
      daysRemaining: 0,
    }
  }

  // 2. DEACTIVATED
  if (status === 'DEACTIVATED') {
    return {
      accessState: 'DEACTIVATED',
      isLimitedAccess: true,
      canPerformWriteOperation: false,
      restrictionReason: 'This device has been deactivated. Activate this device to restore full access.',
      bannerMessage: 'Device Deactivated — Enter a valid software key to activate.',
      bannerType: 'warning',
      offlineGraceRemainingDays: 0,
      daysRemaining: 0,
    }
  }

  // 3. EXPIRED (Explicit expired status or past expiration date)
  if (status === 'EXPIRED' || (state.expiresAt && new Date(state.expiresAt).getTime() < now.getTime())) {
    return {
      accessState: 'EXPIRED',
      isLimitedAccess: true,
      canPerformWriteOperation: false,
      restrictionReason: 'Subscription or evaluation trial has expired. Renew your license to restore full write access.',
      bannerMessage: 'Subscription Expired — Safe limited access active. Renew license to restore write capabilities.',
      bannerType: 'error',
      offlineGraceRemainingDays: 0,
      daysRemaining: 0,
    }
  }

  // 4. ACTIVE Paid License
  // Only enter OFFLINE_GRACE when cloud is explicitly unreachable (false / offlineMode)
  // OR when offlineGraceUntil has genuinely elapsed without re-validation.
  if (status === 'ACTIVE' && mode !== 'TRIAL') {
    const explicitlyOffline = state.cloudReachable === false || state.offlineMode === true
    const graceExpired =
      Boolean(state.offlineGraceUntil) && !isWithinOfflineGracePeriod(state, now)

    if (explicitlyOffline) {
      if (isWithinOfflineGracePeriod(state, now)) {
        const graceDays = Math.max(1, getGraceDays(state, now))
        return {
          accessState: 'OFFLINE_GRACE',
          isLimitedAccess: false,
          canPerformWriteOperation: true,
          restrictionReason: null,
          bannerMessage: `Offline Mode — License verified previously. ${graceDays} ${graceDays === 1 ? 'day' : 'days'} of offline access remaining.`,
          bannerType: 'warning',
          offlineGraceRemainingDays: graceDays,
          daysRemaining: calculateDaysRemaining(state.expiresAt, now),
        }
      }
      return {
        accessState: 'VERIFICATION_REQUIRED',
        isLimitedAccess: true,
        canPerformWriteOperation: false,
        restrictionReason: 'License verification required. Connect to the internet to continue full access.',
        bannerMessage: 'License Verification Required — Connect to internet and refresh license.',
        bannerType: 'error',
        offlineGraceRemainingDays: 0,
        daysRemaining: calculateDaysRemaining(state.expiresAt, now),
      }
    }

    if (state.cloudReachable !== true && graceExpired) {
      return {
        accessState: 'VERIFICATION_REQUIRED',
        isLimitedAccess: true,
        canPerformWriteOperation: false,
        restrictionReason: 'License verification required. Connect to the internet to continue full access.',
        bannerMessage: 'License Verification Required — Connect to internet and refresh license.',
        bannerType: 'error',
        offlineGraceRemainingDays: 0,
        daysRemaining: calculateDaysRemaining(state.expiresAt, now),
      }
    }

    return {
      accessState: 'ACTIVE',
      isLimitedAccess: false,
      canPerformWriteOperation: true,
      restrictionReason: null,
      bannerMessage: null,
      bannerType: 'success',
      offlineGraceRemainingDays: getGraceDays(state, now),
      daysRemaining: calculateDaysRemaining(state.expiresAt, now),
    }
  }

  // 5. TRIAL_ACTIVE
  if (status === 'ACTIVE' || status === 'TRIAL' || mode === 'TRIAL') {
    const expTime = state.trialEndsAt || state.expiresAt
    if (!expTime || new Date(expTime).getTime() >= now.getTime()) {
      const days = calculateDaysRemaining(expTime, now)
      return {
        accessState: 'TRIAL_ACTIVE',
        isLimitedAccess: false,
        canPerformWriteOperation: true,
        restrictionReason: null,
        bannerMessage: `Free Trial Active — ${days} ${days === 1 ? 'day' : 'days'} remaining`,
        bannerType: 'info',
        offlineGraceRemainingDays: getGraceDays(state, now),
        daysRemaining: days,
      }
    }
    return {
      accessState: 'EXPIRED',
      isLimitedAccess: true,
      canPerformWriteOperation: false,
      restrictionReason: 'Your free trial has expired. Please activate your product key to restore full write access.',
      bannerMessage: 'Free Trial Expired — Limited access mode active. Activate software key.',
      bannerType: 'error',
      offlineGraceRemainingDays: 0,
      daysRemaining: 0,
    }
  }

  // 6. OFFLINE_GRACE & VERIFICATION_REQUIRED
  if (state.lastValidatedAt) {
    if (isWithinOfflineGracePeriod(state, now)) {
      const graceDays = Math.max(1, getGraceDays(state, now))
      return {
        accessState: 'OFFLINE_GRACE',
        isLimitedAccess: false,
        canPerformWriteOperation: true,
        restrictionReason: null,
        bannerMessage: `Offline Mode — License verified previously. ${graceDays} ${graceDays === 1 ? 'day' : 'days'} of offline access remaining.`,
        bannerType: 'warning',
        offlineGraceRemainingDays: graceDays,
        daysRemaining: calculateDaysRemaining(state.expiresAt, now),
      }
    }
    return {
      accessState: 'VERIFICATION_REQUIRED',
      isLimitedAccess: true,
      canPerformWriteOperation: false,
      restrictionReason: 'License verification required. Connect to the internet to continue full access.',
      bannerMessage: 'License Verification Required — Connect to internet and refresh license.',
      bannerType: 'error',
      offlineGraceRemainingDays: 0,
      daysRemaining: calculateDaysRemaining(state.expiresAt, now),
    }
  }

  // 7. PENDING (First-time launch / uninitialized)
  if (status === 'PENDING' || status === 'UNINITIALIZED') {
    return {
      accessState: 'PENDING',
      isLimitedAccess: false,
      canPerformWriteOperation: true,
      restrictionReason: null,
      bannerMessage: 'License verification is initializing...',
      bannerType: 'info',
      offlineGraceRemainingDays: 0,
      daysRemaining: 0,
    }
  }

  // 8. ERROR_SAFE Fallback
  return {
    accessState: 'ERROR_SAFE',
    isLimitedAccess: false,
    canPerformWriteOperation: true,
    restrictionReason: null,
    bannerMessage: 'License verification encountered an issue. Your data remains safe.',
    bannerType: 'warning',
    offlineGraceRemainingDays: 0,
    daysRemaining: 0,
  }
}

function canPerformWriteOperation(accessState) {
  return ['TRIAL_ACTIVE', 'ACTIVE', 'OFFLINE_GRACE', 'PENDING', 'ERROR_SAFE'].includes(accessState)
}

function canCreateInvoice(accessState) {
  return canPerformWriteOperation(accessState)
}
function canCreatePurchase(accessState) {
  return canPerformWriteOperation(accessState)
}
function canModifyBusinessData(accessState) {
  return canPerformWriteOperation(accessState)
}

// Data portability and emergency actions are ALWAYS allowed in ALL states
function canExportBusinessData() {
  return true
}
function canBackupDatabase() {
  return true
}
function canRestoreDatabase() {
  return true
}
function canAccessSettings() {
  return true
}
function canActivateLicense() {
  return true
}
function canRefreshLicense() {
  return true
}

function getLicenseRestrictionReason(accessState) {
  switch (accessState) {
    case 'VERIFICATION_REQUIRED':
      return 'License verification required. Connect to the internet to continue full access.'
    case 'EXPIRED':
      return 'Subscription or evaluation trial has expired. Renew your license to restore full write access.'
    case 'BLOCKED':
      return 'This software license has been remotely blocked. Please contact your administrator or software provider.'
    case 'DEACTIVATED':
      return 'This device has been deactivated. Activate this device to restore full access.'
    default:
      return null
  }
}

module.exports = {
  DEFAULT_OFFLINE_GRACE_DAYS,
  BLOCKED_STATUSES,
  resolveLicenseAccess,
  canPerformWriteOperation,
  canCreateInvoice,
  canCreatePurchase,
  canModifyBusinessData,
  canExportBusinessData,
  canBackupDatabase,
  canRestoreDatabase,
  canAccessSettings,
  canActivateLicense,
  canRefreshLicense,
  getLicenseRestrictionReason,
}
