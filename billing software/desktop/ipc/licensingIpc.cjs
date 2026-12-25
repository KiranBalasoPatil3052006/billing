const { assertTrustedSender } = require('../core/security.cjs')
const licensingManager = require('../licensing/licensing-manager.cjs')
const heartbeatManager = require('../licensing/heartbeat-manager.cjs')

function getLiveCloudReachable() {
  const hb = heartbeatManager.getHeartbeatStatus()
  return hb.hasCloudCheck ? hb.cloudReachable : undefined
}

function sanitizeStatusForRenderer(summary) {
  if (!summary || typeof summary !== 'object') return summary
  const { licenseKey: _rawKey, ...safe } = summary
  return safe
}

function registerLicensingIpc({ ipcMain, app, log }) {
  ipcMain.handle('licensing:get-status', event => {
    assertTrustedSender(event)
    try {
      const summary = licensingManager.getStatusSummary({
        app,
        userDataPath: app.getPath('userData'),
        cloudReachable: getLiveCloudReachable(),
      })
      return sanitizeStatusForRenderer(summary)
    } catch (error) {
      log('licensing:get-status failed', error)
      return {
        initialized: false,
        mode: 'NONE',
        status: 'ERROR',
        daysRemaining: 0,
        cloudReachable: false,
        offlineGraceRemainingDays: 0,
        isWithinGrace: false,
        error: 'Unable to read license status.',
      }
    }
  })

  ipcMain.handle('licensing:activate', async (event, activationKey) => {
    assertTrustedSender(event)
    try {
      const result = await licensingManager.activateLicenseKey({
        app,
        userDataPath: app.getPath('userData'),
        activationKey,
        logger: msg => log(`licensing:activate ${msg}`),
      })
      return result?.state ? { ...result, state: sanitizeStatusForRenderer(result.state) } : result
    } catch (error) {
      log('licensing:activate failed', error)
      return {
        success: false,
        error: 'License activation could not be completed. Please try again.',
        code: 'ACTIVATION_ERROR',
      }
    }
  })

  ipcMain.handle('licensing:refresh', async event => {
    assertTrustedSender(event)
    try {
      const result = await licensingManager.refreshLicenseStatus({
        app,
        userDataPath: app.getPath('userData'),
        logger: msg => log(`licensing:refresh ${msg}`),
      })
      return result?.state ? { ...result, state: sanitizeStatusForRenderer(result.state) } : result
    } catch (error) {
      log('licensing:refresh failed', error)
      return {
        success: false,
        error: 'License refresh could not be completed. Please try again.',
        code: 'REFRESH_ERROR',
      }
    }
  })

  ipcMain.handle('licensing:get-access-policy', event => {
    assertTrustedSender(event)
    try {
      return licensingManager.getAccessPolicy({
        app,
        userDataPath: app.getPath('userData'),
        cloudReachable: getLiveCloudReachable(),
      })
    } catch (error) {
      log('licensing:get-access-policy failed', error)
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
  })

  ipcMain.handle('licensing:get-heartbeat-status', event => {
    assertTrustedSender(event)
    try {
      return heartbeatManager.getHeartbeatStatus()
    } catch (error) {
      log('licensing:get-heartbeat-status failed', error)
      return {
        enabled: true,
        running: false,
        cloudReachable: false,
        consecutiveFailures: 0,
        isOnline: false,
        error: 'Unable to read heartbeat status.',
      }
    }
  })
}

module.exports = { registerLicensingIpc }
