const heartbeatManager = require('../../../desktop/licensing/heartbeat-manager.cjs')

module.exports = async function smoke({ win, db, app }) {
  console.log('[SMOKE] Running Phase 16E Cloud Telemetry & Live Monitoring Smoke Test...')

  if (!app) throw new Error('Electron app object is missing in smoke context.')
  if (!db) throw new Error('Database instance is missing in smoke context.')

  // 1. Check heartbeat manager status
  const status = heartbeatManager.getHeartbeatStatus()
  console.log(`[SMOKE] Heartbeat Status: enabled=${status.enabled} running=${status.running} cloudReachable=${status.cloudReachable}`)

  if (!status.enabled) {
    throw new Error('Heartbeat manager is not enabled.')
  }

  // 2. Verify local database table integrity
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()
  if (!tables || tables.length < 5) {
    throw new Error('Local SQLite database schema appears corrupted during smoke test.')
  }

  // 3. Verify license state loading
  const licenseState = require('../../../desktop/licensing/license-state.cjs')
  const state = licenseState.loadLicenseState(app.getPath('userData'))
  console.log(`[SMOKE] Local License State: status=${state.licenseStatus} key=${state.licenseKeyMasked || 'none'}`)

  console.log('[SMOKE] Phase 16E Smoke Test Completed Successfully!')
  return {
    success: true,
    heartbeatStatus: status,
    tablesCount: tables.length,
    licenseStatus: state.licenseStatus,
  }
}
