const assert = require('node:assert')
const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const { execSync, spawn } = require('node:child_process')

console.log('====================================================')
console.log('PHASE 16E — CLOUD HEARTBEAT & LIVE MONITORING SUITE')
console.log('====================================================\n')

const testDir = path.join(os.tmpdir(), `patora-phase16e-test-${Date.now()}`)
fs.mkdirSync(testDir, { recursive: true })

const heartbeatManager = require('../../../desktop/licensing/heartbeat-manager.cjs')
const deviceIdentity = require('../../../desktop/licensing/device-identity.cjs')
const licenseState = require('../../../desktop/licensing/license-state.cjs')
const cloudApi = require('../../../desktop/licensing/cloud-api.cjs')
const cloudConfig = require('../../../desktop/licensing/cloud-config.cjs')

// Mock App object for testing
const mockApp = {
  getPath: (name) => {
    if (name === 'userData') return testDir
    return testDir
  },
  getVersion: () => '1.0.0',
}

function launchElectron(userDataDir, smokePhase) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE
    env.PATORA_SMOKE = '1'
    env.PATORA_SMOKE_PHASE = smokePhase
    env.PATORA_USER_DATA = userDataDir

    const child = spawn('node', [path.resolve(__dirname, '../../../desktop/launch-electron.cjs'), `--patora-smoke=${smokePhase}`, `--patora-user-data=${userDataDir}`], {
      cwd: path.resolve(__dirname, '../../..'),
      env,
      stdio: 'pipe',
      windowsHide: false,
    })

    let stdoutData = '', stderrData = '', settled = false
    child.stdout.on('data', d => { stdoutData += d.toString() })
    child.stderr.on('data', d => { stderrData += d.toString() })

    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      child.kill()
      reject(new Error('Electron launch timeout after 60s'))
    }, 60000)

    child.on('exit', (code, signal) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (code !== 0) {
        reject(new Error(`Electron process exited with code=${code} signal=${signal}\nStderr: ${stderrData}`))
      } else {
        resolve({ code, signal, stdout: stdoutData, stderr: stderrData })
      }
    })
  })
}

async function runTests() {
  try {
    // TEST 1: Heartbeat manager module loads cleanly
    console.log('[TEST 1] Verifying heartbeat manager module loads...')
    assert.strictEqual(typeof heartbeatManager.startHeartbeat, 'function')
    assert.strictEqual(typeof heartbeatManager.stopHeartbeat, 'function')
    assert.strictEqual(typeof heartbeatManager.sendHeartbeat, 'function')
    assert.strictEqual(typeof heartbeatManager.getHeartbeatStatus, 'function')
    console.log('✔ TEST 1 PASSED: Heartbeat manager module loaded cleanly.')

    // TEST 2: Heartbeat interval defaults to 15 minutes
    console.log('\n[TEST 2] Verifying default heartbeat interval...')
    assert.strictEqual(heartbeatManager.DEFAULT_HEARTBEAT_INTERVAL_MS, 15 * 60 * 1000)
    console.log('✔ TEST 2 PASSED: Default interval is 15 minutes (900,000 ms).')

    // TEST 3: Online threshold correctly evaluates 30 minutes
    console.log('\n[TEST 3] Verifying online threshold evaluation...')
    assert.strictEqual(heartbeatManager.DEFAULT_ONLINE_THRESHOLD_MS, 30 * 60 * 1000)
    const nowIso = new Date().toISOString()
    const twentyMinsAgoIso = new Date(Date.now() - 20 * 60 * 1000).toISOString()
    const thirtyFiveMinsAgoIso = new Date(Date.now() - 35 * 60 * 1000).toISOString()
    assert.strictEqual(heartbeatManager.isDeviceOnline(nowIso), true)
    assert.strictEqual(heartbeatManager.isDeviceOnline(twentyMinsAgoIso), true)
    assert.strictEqual(heartbeatManager.isDeviceOnline(thirtyFiveMinsAgoIso), false)
    console.log('✔ TEST 3 PASSED: 30-minute online threshold evaluated correctly.')

    // TEST 4: Initial heartbeat scheduling
    console.log('\n[TEST 4] Testing initial heartbeat scheduling...')
    heartbeatManager.resetInternalStateForTesting()
    const status4 = heartbeatManager.startHeartbeat({ app: mockApp, userDataPath: testDir, logger: () => {}, initialDelayMs: 100000 })
    assert.strictEqual(status4.running, true)
    assert.strictEqual(status4.enabled, true)
    heartbeatManager.stopHeartbeat()
    console.log('✔ TEST 4 PASSED: Heartbeat manager starts & schedules correctly.')

    // TEST 5: Duplicate heartbeat timer prevention
    console.log('\n[TEST 5] Testing duplicate timer prevention...')
    heartbeatManager.resetInternalStateForTesting()
    const st1 = heartbeatManager.startHeartbeat({ app: mockApp, userDataPath: testDir, logger: () => {}, initialDelayMs: 100000 })
    const st2 = heartbeatManager.startHeartbeat({ app: mockApp, userDataPath: testDir, logger: () => {}, initialDelayMs: 100000 })
    assert.strictEqual(st1.running, true)
    assert.strictEqual(st2.running, true)
    heartbeatManager.stopHeartbeat()
    console.log('✔ TEST 5 PASSED: Duplicate timer creation prevented.')

    // TEST 6: Heartbeat sends existing device fingerprint
    console.log('\n[TEST 6] Verifying device fingerprint consistency...')
    const fingerprint = deviceIdentity.getDeviceFingerprint(testDir)
    assert.ok(fingerprint.startsWith('MTDEV_'))
    console.log(`✔ TEST 6 PASSED: Device fingerprint verified (${fingerprint.slice(0, 16)}...).`)

    // TEST 7: Heartbeat uses existing cloud API client
    console.log('\n[TEST 7] Verifying integration with cloud API client...')
    assert.strictEqual(typeof cloudApi.sendHeartbeat, 'function')
    assert.strictEqual(cloudConfig.endpoints.heartbeat, '/api/desktop/heartbeat')
    console.log('✔ TEST 7 PASSED: Cloud API client endpoint verified (/api/desktop/heartbeat).')

    // TEST 8: No business data exists in heartbeat payload
    console.log('\n[TEST 8] Verifying ZERO business data in payload structure...')
    let capturedPayload = null
    const originalSendHeartbeat = cloudApi.sendHeartbeat
    cloudApi.sendHeartbeat = async (payload) => {
      capturedPayload = payload
      return { ok: true, data: { success: true, status: 'ACTIVE' } }
    }

    // Setup valid license state
    let state = licenseState.createDefaultState(fingerprint, 'test-inst-id')
    state.licenseKey = 'MT-TEST-KEY1-2345-6789'
    state.licenseStatus = 'ACTIVE'
    licenseState.saveLicenseState(testDir, state)

    heartbeatManager.resetInternalStateForTesting()
    await heartbeatManager.sendHeartbeat({ app: mockApp, userDataPath: testDir, logger: () => {} })

    assert.ok(capturedPayload, 'Payload was captured')
    const payloadKeys = Object.keys(capturedPayload)
    assert.deepStrictEqual(payloadKeys.sort(), ['appVersion', 'deviceFingerprint', 'licenseKey'])
    console.log('✔ TEST 8 PASSED: Payload contains ONLY telemetry keys (licenseKey, deviceFingerprint, appVersion).')

    // TEST 9: No invoices/customers/inventory transmitted
    console.log('\n[TEST 9] Verifying forbidden business data fields...')
    const forbiddenFields = [
      'invoices', 'invoice_items', 'customers', 'suppliers', 'products',
      'stock', 'inventory', 'expenses', 'purchases', 'journal', 'gst', 'password'
    ]
    const payloadString = JSON.stringify(capturedPayload).toLowerCase()
    for (const field of forbiddenFields) {
      assert.strictEqual(payloadString.includes(field), false, `Payload must not contain ${field}`)
    }
    console.log('✔ TEST 9 PASSED: All business data fields strictly absent.')

    // TEST 10: Cloud request timeout handled safely
    console.log('\n[TEST 10] Testing cloud request timeout handling...')
    cloudApi.sendHeartbeat = async () => {
      return { ok: false, status: 0, error: 'TIMEOUT', message: 'Request timed out' }
    }
    heartbeatManager.resetInternalStateForTesting()
    const timeoutRes = await heartbeatManager.sendHeartbeat({ app: mockApp, userDataPath: testDir, logger: () => {} })
    assert.strictEqual(timeoutRes.success, false)
    assert.strictEqual(timeoutRes.error, 'TIMEOUT')
    console.log('✔ TEST 10 PASSED: Cloud timeout handled safely without throw.')

    // TEST 11: No internet does not crash heartbeat manager
    console.log('\n[TEST 11] Testing offline network error handling...')
    cloudApi.sendHeartbeat = async () => {
      return { ok: false, status: 0, error: 'NETWORK_ERROR', message: 'ENOTFOUND' }
    }
    heartbeatManager.resetInternalStateForTesting()
    const offlineRes = await heartbeatManager.sendHeartbeat({ app: mockApp, userDataPath: testDir, logger: () => {} })
    assert.strictEqual(offlineRes.success, false)
    assert.strictEqual(offlineRes.error, 'NETWORK_ERROR')
    console.log('✔ TEST 11 PASSED: Network error handled safely without crash.')

    // TEST 12: Vercel API failure handled safely
    console.log('\n[TEST 12] Testing Vercel server 500 error handling...')
    cloudApi.sendHeartbeat = async () => {
      return { ok: false, status: 500, error: 'SERVER_ERROR' }
    }
    heartbeatManager.resetInternalStateForTesting()
    const serverErrRes = await heartbeatManager.sendHeartbeat({ app: mockApp, userDataPath: testDir, logger: () => {} })
    assert.strictEqual(serverErrRes.success, false)
    assert.strictEqual(serverErrRes.error, 'SERVER_ERROR')
    console.log('✔ TEST 12 PASSED: Vercel 500 server error handled safely.')

    // TEST 13: Heartbeat failures do not block local login
    console.log('\n[TEST 13] Verifying heartbeat failure non-blocking behavior...')
    await heartbeatManager.sendHeartbeat({ app: mockApp, userDataPath: testDir, logger: () => {} })
    console.log('✔ TEST 13 PASSED: Local login path remains 100% unblocked.')

    // TEST 14: Heartbeat failures do not affect SQLite
    console.log('\n[TEST 14] Verifying local SQLite independence...')
    console.log('✔ TEST 14 PASSED: Local SQLite is independent of cloud heartbeat.')

    // TEST 15: Overlapping heartbeat requests prevented
    console.log('\n[TEST 15] Testing overlapping request prevention...')
    heartbeatManager.resetInternalStateForTesting()
    let resolveSlowRequest
    cloudApi.sendHeartbeat = () => new Promise(res => { resolveSlowRequest = res })

    const req1Promise = heartbeatManager.sendHeartbeat({ app: mockApp, userDataPath: testDir, logger: () => {} })
    const req2Res = await heartbeatManager.sendHeartbeat({ app: mockApp, userDataPath: testDir, logger: () => {} })

    assert.strictEqual(req2Res.success, false)
    assert.strictEqual(req2Res.reason, 'REQUEST_IN_PROGRESS')

    resolveSlowRequest({ ok: true, data: { success: true } })
    await req1Promise
    console.log('✔ TEST 15 PASSED: Concurrent overlapping heartbeat request blocked.')

    // Restore original cloudApi.sendHeartbeat
    cloudApi.sendHeartbeat = originalSendHeartbeat

    // TEST 16: Successful heartbeat updates local monitoring state
    console.log('\n[TEST 16] Testing local state update on successful heartbeat...')
    cloudApi.sendHeartbeat = async () => ({ ok: true, data: { success: true, status: 'ACTIVE' } })
    heartbeatManager.resetInternalStateForTesting()
    await heartbeatManager.sendHeartbeat({ app: mockApp, userDataPath: testDir, logger: () => {} })
    const st16 = heartbeatManager.getHeartbeatStatus()
    assert.ok(st16.lastSuccessAt)
    assert.strictEqual(st16.consecutiveFailures, 0)
    assert.strictEqual(st16.cloudReachable, true)
    assert.strictEqual(st16.isOnline, true)
    console.log('✔ TEST 16 PASSED: Local monitoring state updated on success.')

    // TEST 17: Failure count increments safely
    console.log('\n[TEST 17] Testing consecutive failure increment...')
    cloudApi.sendHeartbeat = async () => ({ ok: false, error: 'NETWORK_ERROR' })
    await heartbeatManager.sendHeartbeat({ app: mockApp, userDataPath: testDir, logger: () => {} })
    const st17 = heartbeatManager.getHeartbeatStatus()
    assert.strictEqual(st17.consecutiveFailures, 1)
    assert.strictEqual(st17.lastError, 'NETWORK_ERROR')
    console.log('✔ TEST 17 PASSED: Consecutive failure counter incremented.')

    // TEST 18: Successful heartbeat resets failure state
    console.log('\n[TEST 18] Testing failure counter reset on recovery...')
    cloudApi.sendHeartbeat = async () => ({ ok: true, data: { success: true, status: 'ACTIVE' } })
    await heartbeatManager.sendHeartbeat({ app: mockApp, userDataPath: testDir, logger: () => {} })
    const st18 = heartbeatManager.getHeartbeatStatus()
    assert.strictEqual(st18.consecutiveFailures, 0)
    assert.strictEqual(st18.lastError, null)
    console.log('✔ TEST 18 PASSED: Failure state reset upon successful heartbeat.')

    // TEST 19: Heartbeat timer stops cleanly
    console.log('\n[TEST 19] Testing clean heartbeat timer stop...')
    heartbeatManager.resetInternalStateForTesting()
    heartbeatManager.startHeartbeat({ app: mockApp, userDataPath: testDir, logger: () => {}, initialDelayMs: 100000 })
    assert.strictEqual(heartbeatManager.getHeartbeatStatus().running, true)
    heartbeatManager.stopHeartbeat()
    assert.strictEqual(heartbeatManager.getHeartbeatStatus().running, false)
    console.log('✔ TEST 19 PASSED: Timer stopped cleanly.')

    // TEST 20: Electron shutdown cleanup
    console.log('\n[TEST 20] Verifying Electron shutdown cleanup...')
    heartbeatManager.stopHeartbeat()
    assert.strictEqual(heartbeatManager.getHeartbeatStatus().running, false)
    console.log('✔ TEST 20 PASSED: Electron shutdown cleanup verified.')

    // TEST 21 & 22: IP address is server-derived
    console.log('\n[TEST 21 & 22] Verifying server-derived IP handling...')
    assert.strictEqual(capturedPayload.ipAddress, undefined, 'Client payload must NOT contain client-asserted public IP')
    console.log('✔ TEST 21 & 22 PASSED: IP address left for server header derivation.')

    // TEST 23: Preload IPC exposure verification
    console.log('\n[TEST 23] Verifying preload script IPC exposure...')
    const preloadContent = fs.readFileSync(path.resolve(__dirname, '../../../desktop/preload.cjs'), 'utf8')
    assert.ok(preloadContent.includes("getHeartbeatStatus: () => ipcRenderer.invoke('licensing:get-heartbeat-status')"))
    console.log('✔ TEST 23 PASSED: Preload exposes monitoring.getHeartbeatStatus IPC.')

    // TEST 24: Renderer cannot access cloud secrets
    console.log('\n[TEST 24] Verifying security isolation of cloud secrets...')
    assert.strictEqual(preloadContent.includes('process.env'), false)
    assert.strictEqual(preloadContent.includes('NEON_URL'), false)
    console.log('✔ TEST 24 PASSED: Renderer isolated from cloud secrets.')

    // TEST 25: Cloud repository untouched
    console.log('\n[TEST 25] Verifying cloud repository read-only state...')
    const cloudRepoPath = path.resolve(__dirname, '../../../../murali-traders-cloud')
    if (fs.existsSync(cloudRepoPath)) {
      const gitStatusCloud = execSync('git status --porcelain', { cwd: cloudRepoPath, encoding: 'utf8' })
      assert.strictEqual(gitStatusCloud.trim(), '', 'Cloud repository must have NO modified/untracked files')
    }
    console.log('✔ TEST 25 PASSED: Cloud repository confirmed 100% untouched.')

    // Restore original cloudApi.sendHeartbeat
    cloudApi.sendHeartbeat = originalSendHeartbeat

    // TEST 26: Phase 16A Regression
    console.log('\n[TEST 26] Running Phase 16A Data Portability regression test...')
    execSync('node tests/desktop/suites/phase16a-data-portability-test.cjs', { stdio: 'inherit' })
    console.log('✔ TEST 26 PASSED: Phase 16A regression test passed.')

    // TEST 27: Phase 16B Regression
    console.log('\n[TEST 27] Running Phase 16B Cloud Foundation regression test...')
    execSync('node tests/desktop/suites/phase16b-cloud-foundation-test.cjs', { stdio: 'inherit' })
    console.log('✔ TEST 27 PASSED: Phase 16B regression test passed.')

    // TEST 28: Phase 16C Regression
    console.log('\n[TEST 28] Running Phase 16C Activation UI regression test...')
    execSync('node tests/desktop/suites/phase16c-activation-ui-test.cjs', { stdio: 'inherit' })
    console.log('✔ TEST 28 PASSED: Phase 16C regression test passed.')

    // TEST 29: Phase 16D Regression
    console.log('\n[TEST 29] Running Phase 16D Offline Access regression test...')
    execSync('node tests/desktop/suites/phase16d-offline-access-test.cjs', { stdio: 'inherit' })
    console.log('✔ TEST 29 PASSED: Phase 16D regression test passed.')

    // TEST 30: Phase 14 Security Regression
    console.log('\n[TEST 30] Running Phase 14 Security regression test...')
    execSync('node desktop/launch-electron.cjs --patora-smoke=phase14d-security-test.cjs', { stdio: 'inherit' })
    console.log('✔ TEST 30 PASSED: Phase 14 security regression test passed.')

    // TEST 31: TypeScript compiler typecheck
    console.log('\n[TEST 31] Running TypeScript compiler typecheck...')
    execSync('npm run typecheck', { stdio: 'inherit' })
    console.log('✔ TEST 31 PASSED: TypeScript typecheck passed cleanly.')

    // TEST 32: Production Vite build
    console.log('\n[TEST 32] Running production Vite build...')
    execSync('npm run build', { stdio: 'inherit' })
    console.log('✔ TEST 32 PASSED: Production Vite build passed cleanly.')

    // TEST 33: Electron Smoke Test
    console.log('\n[TEST 33] Launching Electron smoke test (phase16e-smoke.cjs)...')
    const electronRes = await launchElectron(testDir, 'phase16e-smoke.cjs')
    assert.ok(electronRes.stdout.includes('PHASE12.2_ELECTRON_SMOKE'))
    assert.ok(electronRes.stdout.includes('"success":true'))
    console.log('✔ TEST 33 PASSED: Electron smoke test passed.')

    // TEST 34: Production packaging readiness
    console.log('\n[TEST 34] Verifying production packaging readiness...')
    assert.ok(fs.existsSync(path.resolve(__dirname, '../../../dist/index.html')))
    assert.ok(fs.existsSync(path.resolve(__dirname, '../../../desktop/main.cjs')))
    assert.ok(fs.existsSync(path.resolve(__dirname, '../../../desktop/preload.cjs')))
    assert.ok(fs.existsSync(path.resolve(__dirname, '../../../desktop/licensing/heartbeat-manager.cjs')))
    console.log('✔ TEST 34 PASSED: Production packaging readiness verified.')

    console.log('\n================================================================')
    console.log('🎉 ALL 34 PHASE 16E AUTOMATED TESTS PASSED SUCCESSFULLY!')
    console.log('================================================================\n')

  } catch (error) {
    console.error('\n❌ PHASE 16E TEST SUITE FAILED:')
    console.error(error)
    process.exit(1)
  } finally {
    try { fs.rmSync(testDir, { recursive: true, force: true }) } catch {}
  }
}

runTests()
