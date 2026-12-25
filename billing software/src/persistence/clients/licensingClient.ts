import type {
  ActivationResult,
  HeartbeatStatus,
  LicenseAccessPolicy,
  LicensingStatusSummary,
  RefreshResult,
} from '../types'

const BRIDGE_MISSING_POLICY: LicenseAccessPolicy = {
  accessState: 'VERIFICATION_REQUIRED',
  isLimitedAccess: true,
  canPerformWriteOperation: false,
  restrictionReason: 'Desktop licensing bridge is unavailable. Open the installed desktop application to modify data.',
  bannerMessage: 'Desktop Licensing Unavailable — Read-only preview mode.',
  bannerType: 'warning',
  offlineGraceRemainingDays: 0,
  daysRemaining: 0,
}

export async function getLicensingStatus(): Promise<LicensingStatusSummary | null> {
  const api = window.patoraDesktop?.licensing
  if (api?.getStatus) return api.getStatus()
  return {
    initialized: false,
    mode: 'NONE',
    status: 'UNAVAILABLE',
    daysRemaining: 0,
    cloudReachable: false,
    offlineGraceRemainingDays: 0,
    isWithinGrace: false,
    accessPolicy: BRIDGE_MISSING_POLICY,
  }
}

export async function getLicenseAccessPolicy(): Promise<LicenseAccessPolicy> {
  const api = window.patoraDesktop?.licensing
  if (api?.getAccessPolicy) return api.getAccessPolicy()
  return BRIDGE_MISSING_POLICY
}

export async function activateSoftwareLicense(activationKey: string): Promise<ActivationResult> {
  const api = window.patoraDesktop?.licensing
  if (api?.activate) return api.activate(activationKey)
  return {
    success: false,
    error: 'Software activation is supported in the desktop application runtime.',
    code: 'WEB_FALLBACK',
  }
}

export async function refreshSoftwareLicense(): Promise<RefreshResult> {
  const api = window.patoraDesktop?.licensing
  if (api?.refresh) return api.refresh()
  return {
    success: false,
    offline: true,
    error: 'Software license refresh is supported in the desktop application runtime.',
    code: 'WEB_FALLBACK',
  }
}

export async function getHeartbeatStatus(): Promise<HeartbeatStatus> {
  const api = window.patoraDesktop?.monitoring
  if (api?.getHeartbeatStatus) return api.getHeartbeatStatus()
  return {
    enabled: false,
    running: false,
    cloudReachable: false,
    consecutiveFailures: 0,
    isOnline: false,
  }
}
