const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const assert = require('node:assert/strict')

const root = path.resolve(__dirname, '../../..')
const muraliExe = path.join(root, '.phase13a7-installed-app', 'Murali Traders Business Management System.exe')
const patoraExe = path.join(root, '.phase13a7-installed-app', 'Patora Business Suite.exe')
const installedExe = fs.existsSync(muraliExe) ? muraliExe : patoraExe
const exePath = fs.existsSync(installedExe) ? installedExe : null
const userData = path.join(require('node:os').tmpdir(), `patora-phase14b-userdata-${Date.now()}`)
const logFile = path.join(userData, 'logs', 'patora.log')
const TIMEOUT = 120000

fs.mkdirSync(userData, { recursive: true })

function launchTest() {
  return new Promise((resolve, reject) => {
    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE
    env.PATORA_SMOKE = '1'
    env.PATORA_SMOKE_PHASE = 'phase14b-smoke.cjs'
    env.PATORA_USER_DATA = userData

    let command, args
    if (exePath) {
      command = exePath
      args = [`--patora-user-data=${userData}`]
    } else {
      command = 'node'
      args = [path.join(root, 'desktop', 'launch-electron.cjs'), `--patora-smoke=phase14b-smoke.cjs`, `--patora-user-data=${userData}`]
    }

    console.log(`Launching runner command=${command} args=${args.join(' ')}`)

    const child = spawn(command, args, {
      cwd: exePath ? path.dirname(exePath) : root,
      env,
      stdio: 'pipe',
      windowsHide: false,
    })

    let stdoutData = '', stderrData = '', settled = false

    child.stdout.on('data', d => {
      const s = d.toString()
      process.stdout.write(s)
      stdoutData += s
    })

    child.stderr.on('data', d => {
      const s = d.toString()
      process.stderr.write(s)
      stderrData += s
    })

    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      child.kill()
      reject(new Error(`TIMEOUT after ${TIMEOUT}ms`))
    }, TIMEOUT)

    child.on('exit', (code, signal) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      console.log(`Electron process exited with code=${code} signal=${signal}`)
      if (code !== 0) {
        reject(new Error(`Test process failed with code=${code}`))
      } else {
        resolve({ stdout: stdoutData, stderr: stderrData })
      }
    })

    child.on('error', err => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      reject(err)
    })
  })
}

;(async () => {
  console.log('=== PHASE 14B AUTOMATED EXPORT & SYSTEM METADATA SUITE ===')
  console.log('User Data Dir:', userData)

  const { stdout } = await launchTest()

  // Parse result from stdout
  const match = stdout.match(/PHASE12\.2_ELECTRON_SMOKE (\{.*\})/)
  if (!match) {
    throw new Error('Failed to capture PHASE12.2_ELECTRON_SMOKE JSON output from stdout.')
  }

  const result = JSON.parse(match[1])
  console.log('\n--- Received IPC Results ---')
  console.log(JSON.stringify(result, null, 2))

  console.log('\n--- Step 1: Verify CSV Export ---')
  const csvPath = result.csv?.path
  assert.ok(csvPath, 'CSV path must be present')
  assert.ok(fs.existsSync(csvPath), `CSV file must exist at ${csvPath}`)
  const csvStat = fs.statSync(csvPath)
  assert.ok(csvStat.size > 0, `CSV file size must be > 0 bytes (got ${csvStat.size})`)

  const csvBuffer = fs.readFileSync(csvPath)
  // Verify UTF-8 BOM \uFEFF (EF BB BF)
  assert.equal(csvBuffer[0], 0xEF, 'CSV BOM byte 1 must be 0xEF')
  assert.equal(csvBuffer[1], 0xBB, 'CSV BOM byte 2 must be 0xBB')
  assert.equal(csvBuffer[2], 0xBF, 'CSV BOM byte 3 must be 0xBF')
  const csvText = csvBuffer.toString('utf8')
  assert.ok(csvText.includes('ID,Name,Category,Price'), 'CSV must contain expected header')
  assert.ok(csvText.includes('"Gadget ""B"", Special"'), 'CSV must contain properly escaped quotes and commas')
  console.log(`CSV Export Verified: PASS (${csvStat.size} bytes)`)

  console.log('\n--- Step 2: Verify Excel (.xlsx) Export ---')
  const excelPath = result.excel?.path
  assert.ok(excelPath, 'Excel path must be present')
  assert.ok(fs.existsSync(excelPath), `Excel file must exist at ${excelPath}`)
  const excelStat = fs.statSync(excelPath)
  assert.ok(excelStat.size > 0, `Excel file size must be > 0 bytes (got ${excelStat.size})`)

  const excelBuffer = fs.readFileSync(excelPath)
  // Verify PK zip header magic bytes: 0x50 0x4B 0x03 0x04
  assert.equal(excelBuffer[0], 0x50, 'XLSX PK byte 1 must be 0x50')
  assert.equal(excelBuffer[1], 0x4B, 'XLSX PK byte 2 must be 0x4B')
  assert.equal(excelBuffer[2], 0x03, 'XLSX PK byte 3 must be 0x03')
  assert.equal(excelBuffer[3], 0x04, 'XLSX PK byte 4 must be 0x04')
  console.log(`Excel Export Verified: PASS (${excelStat.size} bytes, valid OpenXML PK Zip Archive)`)

  console.log('\n--- Step 3: Verify PDF Export ---')
  const pdfPath = result.pdf?.path
  assert.ok(pdfPath, 'PDF path must be present')
  assert.ok(fs.existsSync(pdfPath), `PDF file must exist at ${pdfPath}`)
  const pdfStat = fs.statSync(pdfPath)
  assert.ok(pdfStat.size > 0, `PDF file size must be > 0 bytes (got ${pdfStat.size})`)

  const pdfBuffer = fs.readFileSync(pdfPath)
  const pdfHeader = pdfBuffer.toString('utf8', 0, 5)
  assert.equal(pdfHeader, '%PDF-', `PDF signature header must start with %PDF- (got '${pdfHeader}')`)
  console.log(`PDF Export Verified: PASS (${pdfStat.size} bytes, valid PDF document header)`)

  console.log('\n--- Step 4: Verify Dynamic System Metadata ---')
  const info = result.systemInfo
  assert.ok(info, 'System Info object must be present')
  assert.ok(info.app.name, 'App name must be non-empty')
  assert.ok(info.app.version, 'App version must be non-empty')
  assert.ok(info.runtime.electron, 'Electron version must be non-empty')
  assert.ok(info.runtime.chrome, 'Chrome version must be non-empty')
  assert.ok(info.runtime.node, 'Node version must be non-empty')
  assert.ok(info.system.platform, 'OS platform must be non-empty')
  assert.ok(info.system.arch, 'OS arch must be non-empty')
  assert.ok(info.database.sqliteVersion, 'SQLite version must be non-empty')
  assert.ok(typeof info.database.migrationVersion === 'number' && info.database.migrationVersion >= 1, 'Migration version must be a valid number >= 1')
  assert.ok(info.database.path && (info.database.path.endsWith('murali-traders.sqlite') || info.database.path.endsWith('patora.sqlite')), 'Database path must end with murali-traders.sqlite or patora.sqlite')
  assert.ok(info.database.sizeBytes > 0, `Database size must be > 0 bytes (got ${info.database.sizeBytes})`)
  assert.ok(info.paths.userData, 'UserData path must be non-empty')

  console.log('\n========================================')
  console.log('App Name:           ', info.app.name)
  console.log('App Version:        ', info.app.version)
  console.log('Electron Version:   ', info.runtime.electron)
  console.log('Chromium Version:   ', info.runtime.chrome)
  console.log('Node.js Version:    ', info.runtime.node)
  console.log('SQLite Version:     ', info.database.sqliteVersion)
  console.log('Migration Version:  ', info.database.migrationVersion)
  console.log('Database File Size: ', info.database.sizeBytes, 'bytes')
  console.log('Database Path:      ', info.database.path)
  console.log('User Data Directory:', info.paths.userData)
  console.log('========================================')
  console.log('PHASE14B_NATIVE_EXPORT_SYSTEM_METADATA: PASS')
  console.log('========================================')
})().catch(err => {
  console.error('\nPHASE14B_TEST_FAIL:', err)
  process.exit(1)
})
