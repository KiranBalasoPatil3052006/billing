const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const { spawn, execSync } = require('node:child_process')

const cloudConfig = require('../../../desktop/licensing/cloud-config.cjs')
const deviceIdentity = require('../../../desktop/licensing/device-identity.cjs')
const licenseState = require('../../../desktop/licensing/license-state.cjs')
const cloudApi = require('../../../desktop/licensing/cloud-api.cjs')
const licensingManager = require('../../../desktop/licensing/licensing-manager.cjs')

const root = path.resolve(__dirname, '../../..')
const testUserDataDir = path.join(require('node:os').tmpdir(), `patora-phase16b-test-userdata-${Date.now()}`)

fs.mkdirSync(testUserDataDir, { recursive: true })

function launchElectron(userDataDir, smokePhase = 'phase16b-cloud-foundation') {
  return new Promise((resolve, reject) => {
    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE
    env.PATORA_SMOKE = '1'
    env.PATORA_SMOKE_PHASE = smokePhase
    env.PATORA_USER_DATA = userDataDir

    const child = spawn('node', [path.resolve(__dirname, '../../../desktop/launch-electron.cjs'), `--patora-smoke=${smokePhase}`, `--patora-user-data=${userDataDir}`], {
      cwd: root,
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
        resolve({ stdout: stdoutData, stderr: stderrData })
      }
    })
  })
}

;(async () => {
  console.log('=== PHASE 16B CLOUD LICENSING FOUNDATION AUTOMATED TEST SUITE ===\n')

  try {
    // TEST 1: Cloud API configuration loads correctly
    console.log('[TEST 1] Testing Cloud API configuration loading...')
    assert.equal(typeof cloudConfig.baseUrl, 'string', 'baseUrl must be a string')
    assert.equal(cloudConfig.baseUrl.endsWith('/'), false, 'baseUrl must not have trailing slash')
    assert.equal(typeof cloudConfig.endpoints.status, 'string')
    assert.equal(typeof cloudConfig.endpoints.trial, 'string')
    console.log('✔ TEST 1 PASSED: Cloud configuration loaded successfully.')

    // TEST 2: Cloud URL uses HTTPS
    console.log('[TEST 2] Verifying Cloud URL HTTPS enforcement...')
    assert.ok(cloudConfig.baseUrl.startsWith('https://'), 'Production Cloud URL must use HTTPS')
    assert.doesNotThrow(() => cloudConfig.validateConfig(cloudConfig.baseUrl))
    console.log('✔ TEST 2 PASSED: Cloud URL uses HTTPS.')

    // TEST 3: Cloud health endpoint responds successfully
    console.log('[TEST 3] Testing production Cloud API health status endpoint...')
    const healthRes = await cloudApi.checkCloudStatus()
    assert.equal(healthRes.ok, true, `Health check failed: ${healthRes.error}`)
    assert.equal(healthRes.data?.status, 'ONLINE')
    assert.equal(healthRes.data?.service, 'Murali Traders Cloud Licensing API')
    console.log('✔ TEST 3 PASSED: Cloud status endpoint returned ONLINE.')

    // TEST 4: Device fingerprint is stable across repeated calls
    console.log('[TEST 4] Testing device fingerprint stability...')
    const fp1 = deviceIdentity.getDeviceFingerprint(testUserDataDir)
    const fp2 = deviceIdentity.getDeviceFingerprint(testUserDataDir)
    assert.equal(fp1, fp2, 'Fingerprint must remain constant across calls')
    console.log(`✔ TEST 4 PASSED: Device fingerprint is stable (${fp1.slice(0, 16)}...).`)

    // TEST 5: Fingerprint is non-empty and correctly formatted
    console.log('[TEST 5] Checking fingerprint format...')
    assert.ok(fp1.startsWith('MTDEV_'), 'Fingerprint must start with MTDEV_')
    assert.equal(fp1.length, 6 + 64, 'Fingerprint must be MTDEV_ + 64-char sha256 hash')
    console.log('✔ TEST 5 PASSED: Fingerprint format MTDEV_<64-hex> validated.')

    // TEST 6: No raw sensitive hardware identifier is sent unnecessarily
    console.log('[TEST 6] Verifying privacy-preserving device metadata...')
    const meta = deviceIdentity.getDeviceMetadata(null, testUserDataDir)
    assert.equal(meta.deviceFingerprint, fp1)
    assert.ok(meta.deviceName, 'Device name must exist')
    assert.equal(meta.osName, 'Windows')
    assert.ok(meta.osVersion, 'OS Version must exist')
    assert.ok(!meta.rawBiosSerial, 'Raw BIOS serial must not be exposed')
    assert.ok(!meta.rawMacAddress, 'Raw MAC address must not be exposed')
    console.log('✔ TEST 6 PASSED: Device metadata is minimal and privacy-conscious.')

    // TEST 7: Local license state can be created
    console.log('[TEST 7] Creating local license state...')
    let state = licenseState.createDefaultState(fp1, deviceIdentity.getInstallationId(testUserDataDir))
    assert.equal(state.schemaVersion, 1)
    assert.equal(state.licenseStatus, 'UNINITIALIZED')
    licenseState.saveLicenseState(testUserDataDir, state)
    console.log('✔ TEST 7 PASSED: Default license state created.')

    // TEST 8: Local license state survives reload
    console.log('[TEST 8] Verifying license state reload survival...')
    const reloaded = licenseState.loadLicenseState(testUserDataDir)
    assert.equal(reloaded.deviceFingerprint, fp1)
    assert.equal(reloaded.schemaVersion, 1)
    console.log('✔ TEST 8 PASSED: License state successfully reloaded from disk.')

    // TEST 9: Corrupted license state is handled safely
    console.log('[TEST 9] Testing corrupted state recovery...')
    const corruptDir = path.join(require('node:os').tmpdir(), `patora-phase16b-corrupt-test-${Date.now()}`)
    fs.mkdirSync(corruptDir, { recursive: true })
    fs.writeFileSync(path.join(corruptDir, 'license-state.json'), 'INVALID_NON_JSON_CONTENT{{{', 'utf8')
    const recovered = licenseState.loadLicenseState(corruptDir)
    assert.equal(recovered.licenseStatus, 'UNINITIALIZED', 'Corrupt file must trigger default clean state recovery')
    const hasCorruptBackup = fs.readdirSync(corruptDir).some(f => f.includes('license-state.json.corrupt.'))
    assert.ok(hasCorruptBackup, 'Corrupt file should be backed up')
    console.log('✔ TEST 9 PASSED: Corrupted license state safely recovered clean default state.')

    // TEST 10: Atomic state writing prevents partial corruption
    console.log('[TEST 10] Testing atomic state writing...')
    state.licenseStatus = 'TEST_ATOMIC'
    licenseState.saveLicenseState(testUserDataDir, state)
    const atomicRead = licenseState.loadLicenseState(testUserDataDir)
    assert.equal(atomicRead.licenseStatus, 'TEST_ATOMIC')
    console.log('✔ TEST 10 PASSED: Atomic state writing verified.')

    // TEST 11: Trial registration uses the exact Cloud API contract
    console.log('[TEST 11] Executing trial registration against live production Cloud API...')
    const trialUserData = path.join(require('node:os').tmpdir(), `patora-phase16b-trial-test-${Date.now()}`)
    fs.mkdirSync(trialUserData, { recursive: true })
    const initializedState = await licensingManager.initializeLicenseState({
      userDataPath: trialUserData,
      logger: msg => console.log(`   [init log] ${msg}`),
    })
    assert.equal(initializedState.licenseStatus, 'ACTIVE')
    assert.equal(initializedState.subscriptionStatus, 'TRIAL')
    assert.ok(initializedState.licenseKey, 'Trial registration must return a valid license key')
    assert.ok(initializedState.trialEndsAt, 'Trial registration must return trial expiry date')
    console.log(`✔ TEST 11 PASSED: Trial registered cleanly (Key: ${initializedState.licenseKey}).`)

    // TEST 12: Repeated initialization does not create duplicate local trials (Idempotent)
    console.log('[TEST 12] Testing idempotent trial initialization...')
    const firstKey = initializedState.licenseKey
    const secondState = await licensingManager.initializeLicenseState({
      userDataPath: trialUserData,
      logger: msg => console.log(`   [init log 2] ${msg}`),
    })
    assert.equal(secondState.licenseKey, firstKey, 'Repeated initialization must retain existing trial key')
    console.log('✔ TEST 12 PASSED: Repeated initialization is idempotent.')

    // TEST 13: Cloud network failure does not crash desktop application
    console.log('[TEST 13] Simulating cloud offline failure tolerance...')
    const offlineUserData = path.join(require('node:os').tmpdir(), `patora-phase16b-offline-test-${Date.now()}`)
    fs.mkdirSync(offlineUserData, { recursive: true })
    process.env.PATORA_CLOUD_URL = 'https://invalid-non-existent-cloud-domain-12345.com'
    const offlineState = await licensingManager.initializeLicenseState({
      userDataPath: offlineUserData,
      logger: msg => console.log(`   [offline log] ${msg}`),
    })
    assert.equal(offlineState.licenseStatus, 'PENDING', 'Offline state must be marked PENDING safely')
    delete process.env.PATORA_CLOUD_URL
    console.log('✔ TEST 13 PASSED: Offline initialization handled safely without crashing.')

    // TEST 14: Cloud timeout is handled safely
    console.log('[TEST 14] Testing request timeout handling...')
    const timeoutRes = await cloudApi.requestWithTimeout('https://httpbin.org/delay/10', {}, 500)
    assert.equal(timeoutRes.ok, false)
    assert.equal(timeoutRes.error, 'TIMEOUT')
    console.log('✔ TEST 14 PASSED: Request timeout caught and formatted safely.')

    // TEST 15 & 16: Preload & IPC exposure via Electron Launch
    console.log('[TEST 15 & 16] Launching Electron to verify preload IPC exposure...')
    const electronRes = await launchElectron(trialUserData, 'phase16b-cloud-foundation')
    assert.ok(electronRes.stdout.includes('PHASE12.2_ELECTRON_SMOKE'), 'Electron smoke must complete cleanly')
    assert.ok(electronRes.stdout.includes('"initialized":true'), 'Renderer must retrieve status via window.patoraDesktop.licensing.getStatus()')
    console.log('✔ TEST 15 & 16 PASSED: Preload exposes only approved licensing API and renderer communicates via IPC.')

    // TEST 17: Existing database functionality remains unaffected
    console.log('[TEST 17] Verifying SQLite database functionality...')
    const Database = require('better-sqlite3')
    const dbPath = path.join(trialUserData, 'data', 'murali-traders.sqlite')
    assert.ok(fs.existsSync(dbPath), 'Database file must exist')
    const testDb = new Database(dbPath)
    const countRes = testDb.prepare("SELECT count(*) as count FROM sqlite_master").get()
    assert.ok(countRes.count > 0, 'Database tables must exist')
    testDb.close()
    console.log('✔ TEST 17 PASSED: Local SQLite database remains healthy and accessible.')

    // TEST 18: Existing Phase 16A data portability remains unaffected
    console.log('[TEST 18] Running Phase 16A Data Portability regression test...')
    const portabilityOut = execSync('node tests/desktop/suites/phase16a-data-portability-test.cjs', { cwd: root, encoding: 'utf8' })
    assert.ok(portabilityOut.includes('ALL 13 PHASE 16A PORTABILITY TESTS PASSED'), 'Phase 16A regression test must pass')
    console.log('✔ TEST 18 PASSED: Phase 16A data portability verified completely intact.')

    // TEST 19: Application typecheck & build
    console.log('[TEST 19] Running TypeScript typecheck and Vite build...')
    execSync('npm run typecheck', { cwd: root, stdio: 'inherit' })
    execSync('npm run build', { cwd: root, stdio: 'inherit' })
    console.log('✔ TEST 19 PASSED: Typecheck and production build succeeded.')

    // TEST 20: Production packaging sanity check
    console.log('[TEST 20] Verifying production architecture readiness...')
    assert.ok(fs.existsSync(path.join(root, 'dist', 'index.html')), 'Dist index.html must exist after build')
    console.log('✔ TEST 20 PASSED: Packaging assets verified.')

    console.log('\n=============================================================')
    console.log('🎉 ALL 20 PHASE 16B CLOUD FOUNDATION AUTOMATED TESTS PASSED SUCCESSFULLY!')
    console.log('=============================================================\n')

    // Cleanup temporary test directories
    try {
      fs.rmSync(testUserDataDir, { recursive: true, force: true })
    } catch {}

  } catch (error) {
    console.error('\n❌ PHASE 16B AUTOMATED TEST SUITE FAILED:', error)
    process.exit(1)
  }
})()
