const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const assert = require('node:assert/strict')
const Database = require('better-sqlite3')

const root = path.resolve(__dirname, '../../..')
const installedMuraliExe = path.join(root, '.phase13a7-installed-app', 'Murali Traders Business Management System.exe')
const installedPatoraExe = path.join(root, '.phase13a7-installed-app', 'Patora Business Suite.exe')
const exe = process.env.PATORA_INSTALLED_EXE || (fs.existsSync(installedMuraliExe) ? installedMuraliExe : installedPatoraExe)
const userData = path.join(require('node:os').tmpdir(), `patora-phase14a-userdata-${Date.now()}`)
const backupFile = path.join(require('node:os').tmpdir(), `patora-phase14a-backup-${Date.now()}.sqlite`)
const logFile = path.join(userData, 'logs', 'patora.log')
function getSqlitePath() {
  const m = path.join(userData, 'data', 'murali-traders.sqlite')
  const p = path.join(userData, 'data', 'patora.sqlite')
  return fs.existsSync(m) ? m : p
}
const TIMEOUT = 120000

fs.mkdirSync(userData, { recursive: true })

function launch(label, customScript) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE
    env.PATORA_SMOKE = '1'
    env.PATORA_SMOKE_PHASE = customScript
    env.PATORA_USER_DATA = userData
    env.PATORA_BACKUP_FILE = backupFile
    env.PATORA_RESTORE_FILE = backupFile

    const child = spawn(exe, [`--patora-user-data=${userData}`], {
      cwd: path.dirname(exe),
      env,
      stdio: 'pipe',
      windowsHide: false,
    })

    let out = '', settled = false
    child.stdout.on('data', d => { const s = d.toString(); process.stdout.write(s); out += s })
    child.stderr.on('data', d => process.stderr.write(d.toString()))

    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      child.kill()
      reject(new Error(`[${label}] TIMEOUT after ${TIMEOUT}ms`))
    }, TIMEOUT)

    child.on('exit', (code, sig) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      console.log(`[${label}] EXIT code=${code} signal=${sig}`)
      if (code !== 0) reject(new Error(`[${label}] failed code=${code}`))
      else resolve()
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
  console.log('=== PHASE 14A BACKUP & RESTORE AUTOMATED SUITE ===')
  console.log('Executable Target:', exe)
  console.log('User Data Dir:    ', userData)
  console.log('Backup Target File:', backupFile)

  // Step 1: Initial business lifecycle run to seed database
  console.log('\n--- Step 1: Initialize Database & Lifecycle ---')
  await launch('lifecycle-init', 'phase13a6-lifecycle')

  // Inspect database after lifecycle run
  const db1 = new Database(getSqlitePath(), { readonly: true })
  const customerCountInitial = db1.prepare('SELECT COUNT(*) count FROM customers').get().count
  const invoiceCountInitial = db1.prepare('SELECT COUNT(*) count FROM invoices').get().count
  db1.close()

  console.log(`Initial DB State: ${customerCountInitial} customers, ${invoiceCountInitial} invoices`)

  // Step 2: Insert unique Phase 14A test data
  console.log('\n--- Step 2: Insert Phase 14A Specific Business Data ---')
  const dbWrite = new Database(getSqlitePath())
  dbWrite.prepare("INSERT INTO customers (id, name, contact, phone, address, city, state, pincode, category, status, credit_limit, since, last_transaction, created_at, updated_at) VALUES ('C14A', 'Phase 14A Enterprise Customer', 'Audit Owner', '9991414141', '14A Tech Park', 'Mumbai', 'Maharashtra', '400001', 'retail', 'active', 50000, '2026-09-09', '—', datetime('now'), datetime('now'))").run()
  dbWrite.prepare("INSERT INTO products (id, name, sku, brand, category, unit, purchase_rate, selling_rate, mrp, gst_pct, stock, min_stock, max_stock, location, supplier, status, last_updated) VALUES ('PRD14A', 'Phase 14A Core Asset', 'SKU-14A-SAFE', 'Generic', 'other', 'pcs', 50, 80, 80, 18, 100, 5, 200, 'Main Store', 'Phase 13A6 Supplier', 'active', datetime('now'))").run()
  dbWrite.close()

  const dbCheck = new Database(getSqlitePath(), { readonly: true })
  const custCheck = dbCheck.prepare("SELECT name FROM customers WHERE id='C14A'").get()
  const prodCheck = dbCheck.prepare("SELECT name FROM products WHERE id='PRD14A'").get()
  dbCheck.close()

  assert.equal(custCheck.name, 'Phase 14A Enterprise Customer')
  assert.equal(prodCheck.name, 'Phase 14A Core Asset')
  console.log('Confirmed Phase 14A test data inserted successfully.')

  // Step 3: Trigger physical SQLite online backup via IPC in Electron runtime
  console.log('\n--- Step 3: Perform Physical Online Database Backup ---')
  await launch('backup-execution', 'phase14a-backup-smoke.cjs')

  assert(fs.existsSync(backupFile), 'Backup file was not created on disk!')
  const backupSize = fs.statSync(backupFile).size
  assert(backupSize > 0, 'Backup file is 0 bytes!')
  console.log(`Backup File Successfully Created: ${backupFile} (${backupSize} bytes)`)

  // Step 4: Verify backup file integrity
  const backupDb = new Database(backupFile, { readonly: true })
  const backupIntegrity = backupDb.prepare('PRAGMA integrity_check').get().integrity_check
  assert.equal(backupIntegrity, 'ok', 'Backup database integrity check failed!')
  const backupCust = backupDb.prepare("SELECT name FROM customers WHERE id='C14A'").get()
  assert.equal(backupCust.name, 'Phase 14A Enterprise Customer', 'Backup file missing Phase 14A test customer!')
  backupDb.close()
  console.log('Backup File Verified: Integrity OK, Phase 14A data present.')

  // Step 5: Modify active database data (destructive modification)
  console.log('\n--- Step 5: Mutate Active Database (Simulate Data Loss/Modification) ---')
  const dbMutate = new Database(getSqlitePath())
  dbMutate.prepare("DELETE FROM customers WHERE id='C14A'").run()
  dbMutate.prepare("INSERT INTO customers (id, name, contact, phone, address, city, state, pincode, category, status, credit_limit, since, last_transaction, created_at, updated_at) VALUES ('C999', 'CORRUPT MUTATED PARTY', 'Bad Contact', '0000000000', 'Nowhere', 'None', 'None', '000000', 'retail', 'active', 0, '2026-09-09', '—', datetime('now'), datetime('now'))").run()
  dbMutate.close()

  const dbMutatedCheck = new Database(getSqlitePath(), { readonly: true })
  assert.equal(dbMutatedCheck.prepare("SELECT COUNT(*) count FROM customers WHERE id='C14A'").get().count, 0)
  assert.equal(dbMutatedCheck.prepare("SELECT COUNT(*) count FROM customers WHERE id='C999'").get().count, 1)
  dbMutatedCheck.close()
  console.log('Confirmed Active Database Mutated: C14A deleted, C999 added.')

  // Step 6: Trigger database restore via IPC in Electron runtime
  console.log('\n--- Step 6: Perform Database Restore with Automatic Safety Backup ---')
  await launch('restore-execution', 'phase14a-restore-smoke.cjs')

  // Step 7: Verify safety backup creation, restored data, and database integrity
  console.log('\n--- Step 7: Verify Safety Backup & Data Restoration ---')
  const dataFiles = fs.readdirSync(path.join(userData, 'data'))
  const safetyBackups = dataFiles.filter(f => f.startsWith('patora-safety-backup-') && f.endsWith('.sqlite'))
  assert(safetyBackups.length >= 1, 'Automatic safety backup file was not created!')
  const safetyPath = path.join(userData, 'data', safetyBackups[0])
  console.log(`Safety Backup Confirmed: ${safetyPath} (${fs.statSync(safetyPath).size} bytes)`)

  const dbRestored = new Database(getSqlitePath(), { readonly: true })
  const restoredIntegrity = dbRestored.prepare('PRAGMA integrity_check').get().integrity_check
  assert.equal(restoredIntegrity, 'ok', 'Restored database integrity check failed!')
  
  const restoredC14A = dbRestored.prepare("SELECT name FROM customers WHERE id='C14A'").get()
  const restoredC999 = dbRestored.prepare("SELECT COUNT(*) count FROM customers WHERE id='C999'").get().count
  const restoredVersion = dbRestored.prepare('SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1').get().version
  dbRestored.close()

  assert(restoredC14A && restoredC14A.name === 'Phase 14A Enterprise Customer', 'Restored database missing original customer C14A!')
  assert.equal(restoredC999, 0, 'Restored database still contains mutated data C999!')
  assert.ok(restoredVersion >= 2, 'Restored database schema migration version incorrect!')

  console.log('Restored Database Verification Passed!')

  // Step 8: Restart verification to confirm restart persistence
  console.log('\n--- Step 8: Verify App Restart Persistence ---')
  await launch('restart-verify', 'phase13a6-verify')

  console.log('\n========================================')
  console.log('Backup File Path:        ', backupFile)
  console.log('Backup File Size:        ', `${backupSize} bytes`)
  console.log('Safety Backup Path:      ', safetyPath)
  console.log('Restored Database Path:  ', getSqlitePath())
  console.log('Restored Customer (C14A):', restoredC14A.name)
  console.log('Mutated Data (C999):     ', 'Purged (0 records)')
  console.log('Database Integrity:      ', restoredIntegrity)
  console.log('Schema Migration:        ', restoredVersion)
  console.log('========================================')
  console.log('PHASE14A_BACKUP_RESTORE: PASS')
  console.log('========================================')
})().catch(err => {
  console.error('\n========================================')
  console.error('PHASE14A_BACKUP_RESTORE: BLOCKED')
  console.error('Error:', err.stack || err)
  console.error('========================================')
  process.exit(1)
})
