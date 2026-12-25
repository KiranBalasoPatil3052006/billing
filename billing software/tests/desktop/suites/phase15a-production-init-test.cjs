const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const assert = require('node:assert/strict')
const Database = require('better-sqlite3')

const root = path.resolve(__dirname, '../../..')
const muraliExe = path.join(root, '.phase13a7-installed-app', 'Murali Traders Business Management System.exe')
const patoraExe = path.join(root, '.phase13a7-installed-app', 'Patora Business Suite.exe')
const exePath = fs.existsSync(muraliExe) ? muraliExe : (fs.existsSync(patoraExe) ? patoraExe : null)

const userData = path.join(require('node:os').tmpdir(), `patora-phase15a-userdata-${Date.now()}`)
const prodAppDataPath = path.join(process.env.APPDATA || path.join(require('node:os').homedir(), 'AppData', 'Roaming'), 'Murali Traders')
const TIMEOUT = 120000

fs.mkdirSync(userData, { recursive: true })

const prodAppDataExistsBefore = fs.existsSync(prodAppDataPath)
const prodAppDataStatBefore = prodAppDataExistsBefore ? fs.statSync(prodAppDataPath).mtimeMs : null

function launchSmoke(phaseScript, mode = 'init') {
  return new Promise((resolve, reject) => {
    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE
    env.PATORA_SMOKE = '1'
    env.PATORA_SMOKE_PHASE = phaseScript
    env.PATORA_SMOKE_MODE = mode
    env.PATORA_USER_DATA = userData

    let command, args
    if (exePath) {
      command = exePath
      args = [`--patora-user-data=${userData}`]
    } else {
      command = 'node'
      args = [path.join(root, 'desktop', 'launch-electron.cjs'), `--patora-smoke=${phaseScript}`, `--patora-user-data=${userData}`]
    }

    const child = spawn(command, args, { cwd: exePath ? path.dirname(exePath) : root, env, stdio: 'pipe' })

    let out = '', settled = false
    child.stdout.on('data', d => { const s = d.toString(); process.stdout.write(s); out += s })
    child.stderr.on('data', d => process.stderr.write(d.toString()))

    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      child.kill()
      reject(new Error(`TIMEOUT after ${TIMEOUT}ms`))
    }, TIMEOUT)

    child.on('exit', (code, sig) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (code !== 0) reject(new Error(`Runner failed with exit code ${code}`))
      else resolve(out)
    })
  })
}

;(async () => {
  console.log('=== PHASE 15A PRODUCTION ISOLATION & FIRST-RUN OWNER TEST ===')
  console.log('Isolated User Data Dir:', userData)
  console.log('Production AppData Path:', prodAppDataPath)

  // TEST 1: Fresh userData directory starts empty
  const dataFilesBefore = fs.readdirSync(userData)
  assert.equal(dataFilesBefore.length, 0, 'TEST 1 FAIL: Fresh userData directory must start empty!')
  console.log('TEST 1 PASS: Fresh userData directory starts empty.')

  // TEST 2, 3, 4, 5, 6, 7: Run Init Phase
  console.log('\n--- Running Init Phase (First-Run Owner Creation) ---')
  await launchSmoke('desktop/phase15a-smoke.cjs', 'init')

  // TEST 2 Verification: Database file created
  const dbPath = path.join(userData, 'data', 'murali-traders.sqlite')
  const fallbackDbPath = path.join(userData, 'data', 'patora.sqlite')
  const actualDbPath = fs.existsSync(dbPath) ? dbPath : (fs.existsSync(fallbackDbPath) ? fallbackDbPath : null)
  assert(actualDbPath && fs.existsSync(actualDbPath), 'TEST 2 FAIL: Database file was not created in isolated directory!')
  console.log('TEST 2 PASS: Database created at:', actualDbPath)

  // TEST 3 & 4 & 7 Direct SQLite Audit
  const db = new Database(actualDbPath, { readonly: true })
  const migrationVersion = db.prepare('SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1').get().version
  assert.equal(migrationVersion, 3, 'TEST 3 FAIL: Migration version must be 3!')
  console.log('TEST 3 PASS: Migration version = 3.')

  const ownerUser = db.prepare("SELECT * FROM users WHERE username='murali-owner-test'").get()
  assert(ownerUser, 'TEST 6 FAIL: Created owner user not found in SQLite!')
  assert.equal(ownerUser.role, 'Admin', 'TEST 6 FAIL: Created owner role must be Admin!')
  assert(ownerUser.password_hash.startsWith('pbkdf2:'), 'TEST 7 FAIL: Password hash must start with pbkdf2:')
  console.log('TEST 4, 5, 6, 7 PASS: Owner user created with PBKDF2 hash:', ownerUser.password_hash.substring(0, 15) + '...')
  db.close()

  // TEST 8 & 9: Restart Application and Verify Persistence & Login
  console.log('\n--- Running Restart Verification Phase ---')
  await launchSmoke('desktop/phase15a-smoke.cjs', 'verify')
  console.log('TEST 8 & 9 PASS: Application restart persistence, owner login, and wrong password rejection verified.')

  // TEST 10: Verify Production AppData directory was NOT modified/touched by test execution
  if (!prodAppDataExistsBefore) {
    assert.equal(fs.existsSync(prodAppDataPath), false, 'TEST 10 FAIL: Isolated test execution created production AppData directory!')
  } else {
    const prodAppDataStatAfter = fs.statSync(prodAppDataPath).mtimeMs
    assert.equal(prodAppDataStatBefore, prodAppDataStatAfter, 'TEST 10 FAIL: Isolated test execution modified production AppData directory!')
  }
  console.log('TEST 10 PASS: Production AppData directory remained untouched during test execution.')

  console.log('\n========================================')
  console.log('PHASE15A_PRODUCTION_INITIALIZATION: PASS')
  console.log('========================================')
})().catch(err => {
  console.error('\n========================================')
  console.error('PHASE15A_PRODUCTION_INITIALIZATION: BLOCKED')
  console.error('Error:', err.message || err)
  console.error('========================================')
  process.exit(1)
})
