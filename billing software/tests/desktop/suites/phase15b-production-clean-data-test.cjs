const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const assert = require('node:assert/strict')
const Database = require('better-sqlite3')

const root = path.resolve(__dirname, '../../..')
const muraliExe = path.join(root, '.phase13a7-installed-app', 'Murali Traders Business Management System.exe')
const patoraExe = path.join(root, '.phase13a7-installed-app', 'Patora Business Suite.exe')
const exePath = fs.existsSync(muraliExe) ? muraliExe : (fs.existsSync(patoraExe) ? patoraExe : null)

const userData = path.join(require('node:os').tmpdir(), `patora-phase15b-userdata-${Date.now()}`)
const prodAppDataPath = path.join(process.env.APPDATA || path.join(require('node:os').homedir(), 'AppData', 'Roaming'), 'Murali Traders')
const TIMEOUT = 120000

fs.mkdirSync(userData, { recursive: true })

const prodAppDataExistsBefore = fs.existsSync(prodAppDataPath)
const prodAppDataStatBefore = prodAppDataExistsBefore ? fs.statSync(prodAppDataPath).mtimeMs : null

function launchSmoke(phaseScript) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE
    env.PATORA_SMOKE = '1'
    env.PATORA_SMOKE_PHASE = phaseScript
    env.PATORA_USER_DATA = userData

    const command = 'node'
    const args = [path.join(root, 'desktop', 'launch-electron.cjs'), `--patora-smoke=${phaseScript}`, `--patora-user-data=${userData}`]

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
  console.log('=== PHASE 15B PRODUCTION CLEAN DATA & REAL DATABASE ENFORCEMENT TEST ===')
  console.log('Isolated User Data Dir:', userData)
  console.log('Production AppData Path:', prodAppDataPath)

  // Step 1: Launch electron with Phase 15B clean data smoke script
  await launchSmoke('desktop/phase15b-smoke.cjs')

  // Step 2: Database File Location Audit
  const dbPath = path.join(userData, 'data', 'murali-traders.sqlite')
  const fallbackDbPath = path.join(userData, 'data', 'patora.sqlite')
  const actualDbPath = fs.existsSync(dbPath) ? dbPath : (fs.existsSync(fallbackDbPath) ? fallbackDbPath : null)
  assert(actualDbPath && fs.existsSync(actualDbPath), 'TEST 1 FAIL: Database file was not created in isolated directory!')
  console.log('TEST 1 PASS: Database created at:', actualDbPath)

  // Step 3: Direct SQLite Table Audits
  const db = new Database(actualDbPath, { readonly: true })
  
  const customersCount = db.prepare('SELECT COUNT(*) c FROM customers').get().c
  assert.equal(customersCount, 0, 'TEST 2 FAIL: Fresh SQLite database must have 0 customers!')

  const suppliersCount = db.prepare('SELECT COUNT(*) c FROM suppliers').get().c
  assert.equal(suppliersCount, 0, 'TEST 3 FAIL: Fresh SQLite database must have 0 suppliers!')

  const productsCount = db.prepare('SELECT COUNT(*) c FROM products').get().c
  assert.equal(productsCount, 0, 'TEST 4 FAIL: Fresh SQLite database must have 0 products!')

  const invoicesCount = db.prepare('SELECT COUNT(*) c FROM invoices').get().c
  assert.equal(invoicesCount, 0, 'TEST 5 FAIL: Fresh SQLite database must have 0 invoices!')

  const purchasesCount = db.prepare('SELECT COUNT(*) c FROM purchases').get().c
  assert.equal(purchasesCount, 0, 'TEST 6 FAIL: Fresh SQLite database must have 0 purchases!')

  const journalEntriesCount = db.prepare('SELECT COUNT(*) c FROM journal_entries').get().c
  assert.equal(journalEntriesCount, 0, 'TEST 7 FAIL: Fresh SQLite database must have 0 journal entries!')

  const stockMovementsCount = db.prepare('SELECT COUNT(*) c FROM stock_movements').get().c
  assert.equal(stockMovementsCount, 0, 'TEST 8 FAIL: Fresh SQLite database must have 0 stock movements!')

  console.log('TEST 2..8 PASS: All business tables in fresh SQLite DB contain 0 records.')
  db.close()

  // Step 4: Verify Production AppData directory remained untouched during test execution
  if (!prodAppDataExistsBefore) {
    assert.equal(fs.existsSync(prodAppDataPath), false, 'TEST 9 FAIL: Isolated test execution created production AppData directory!')
  } else {
    const prodAppDataStatAfter = fs.statSync(prodAppDataPath).mtimeMs
    assert.equal(prodAppDataStatBefore, prodAppDataStatAfter, 'TEST 9 FAIL: Isolated test execution modified production AppData directory!')
  }
  console.log('TEST 9 PASS: Production AppData directory remained untouched during test execution.')

  console.log('\n========================================')
  console.log('PHASE15B_PRODUCTION_CLEAN_DATA: PASS')
  console.log('========================================')
})().catch(err => {
  console.error('\n========================================')
  console.error('PHASE15B_PRODUCTION_CLEAN_DATA: BLOCKED')
  console.error('Error:', err.message || err)
  console.error('========================================')
  process.exit(1)
})
