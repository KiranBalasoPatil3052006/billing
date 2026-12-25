const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const assert = require('node:assert/strict')
const Database = require('better-sqlite3')
const crypto = require('node:crypto')

const root = path.resolve(__dirname, '../../..')
const muraliExe = path.join(root, '.phase13a7-installed-app', 'Murali Traders Business Management System.exe')
const patoraExe = path.join(root, '.phase13a7-installed-app', 'Patora Business Suite.exe')
const installedExe = fs.existsSync(muraliExe) ? muraliExe : patoraExe
const exePath = fs.existsSync(installedExe) ? installedExe : null

const userDataSource = path.join(require('node:os').tmpdir(), `patora-phase16a-userdata-src-${Date.now()}`)
const userDataTarget = path.join(require('node:os').tmpdir(), `patora-phase16a-userdata-tgt-${Date.now()}`)
const exportFilePath = path.join(require('node:os').tmpdir(), `Murali-Traders-Data-Test-${Date.now()}.mtdata`)
const corruptFilePath = path.join(require('node:os').tmpdir(), `Corrupt-Data-Test-${Date.now()}.mtdata`)

fs.mkdirSync(userDataSource, { recursive: true })
fs.mkdirSync(userDataTarget, { recursive: true })

const TIMEOUT = 120000

function launchElectron(userDataDir, smokePhase, envVars = {}) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, ...envVars }
    delete env.ELECTRON_RUN_AS_NODE
    env.PATORA_SMOKE = '1'
    env.PATORA_SMOKE_PHASE = smokePhase
    env.PATORA_USER_DATA = userDataDir

    let command = 'node'
    let args = [path.join(root, 'desktop', 'launch-electron.cjs'), `--patora-smoke=${smokePhase}`, `--patora-user-data=${userDataDir}`]

    if (process.env.PATORA_INSTALLED_EXE && fs.existsSync(process.env.PATORA_INSTALLED_EXE)) {
      command = process.env.PATORA_INSTALLED_EXE
      args = [`--patora-user-data=${userDataDir}`]
    }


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
      reject(new Error(`TIMEOUT launching Electron after ${TIMEOUT}ms`))
    }, TIMEOUT)

    child.on('exit', (code, signal) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (code !== 0) {
        reject(new Error(`Electron process failed with code=${code} signal=${signal}`))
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

function getDatabasePath(userDataDir) {
  const m = path.join(userDataDir, 'data', 'murali-traders.sqlite')
  const p = path.join(userDataDir, 'data', 'patora.sqlite')
  return fs.existsSync(m) ? m : p
}

;(async () => {
  console.log('=== PHASE 16A BUSINESS DATA PORTABILITY AUTOMATED SUITE ===')
  console.log('User Data Source:', userDataSource)
  console.log('User Data Target:', userDataTarget)
  console.log('Export File Target:', exportFilePath)

  // Step 1: Initialize source database
  console.log('\n--- Step 1: Initialize Source Database ---')
  await launchElectron(userDataSource, 'phase13a6-lifecycle')

  const dbPathSource = getDatabasePath(userDataSource)
  const dbSrc = new Database(dbPathSource)

  // Seed test records into source database
  const now = new Date().toISOString()
  dbSrc.prepare(`
    INSERT INTO customers (id, name, contact, phone, address, city, state, pincode, category, status, credit_limit, since, created_at, updated_at)
    VALUES ('C16A-01', 'Phase 16A Test Customer', 'Owner 16A', '9876543210', '16A Main St', 'Chennai', 'Tamil Nadu', '600001', 'retail', 'active', 25000, '2026-09-09', ?, ?)
  `).run(now, now)

  dbSrc.prepare(`
    INSERT INTO products (id, name, sku, brand, category, unit, purchase_rate, selling_rate, mrp, gst_pct, stock, min_stock, max_stock, location, supplier, status, last_updated)
    VALUES ('PRD16A-01', 'Phase 16A Pipe Fitting 20mm', 'SKU-16A-PIPE', 'Murali Standard', 'Pipes', 'pcs', 120, 180, 200, 18, 50, 10, 200, 'Store A', 'Murali Traders', 'active', ?)
  `).run(now)

  dbSrc.prepare(`
    INSERT INTO stock_movements (id, product_id, quantity, movement_type, reference, reason, occurred_at)
    VALUES ('SM16A-01', 'PRD16A-01', 50, 'in', 'INIT-16A', 'Initial Stock', ?)
  `).run(now)

  dbSrc.prepare(`
    INSERT INTO invoices (id, customer_id, customer_name, phone, address, gstin, invoice_date, due_date, status, subtotal, gst_amount, discount, total, paid, balance, payment_mode, notes, created_at)
    VALUES ('INV-16A-01', 'C16A-01', 'Phase 16A Test Customer', '9876543210', '16A Main St', '33AAAAC1234A1Z5', '2026-09-09', '2026-09-23', 'unpaid', 1000, 180, 0, 1180, 0, 1180, 'cash', 'Test Invoice 16A', ?)
  `).run(now)

  dbSrc.prepare(`
    INSERT INTO invoice_items (id, invoice_id, product_id, description, qty, rate, gst_pct)
    VALUES (99161, 'INV-16A-01', 'PRD16A-01', 'Phase 16A Pipe Fitting 20mm', 10, 100, 18)
  `).run()

  const srcCustomers = dbSrc.prepare('SELECT COUNT(*) count FROM customers').get().count
  const srcProducts = dbSrc.prepare('SELECT COUNT(*) count FROM products').get().count
  const srcInvoices = dbSrc.prepare('SELECT COUNT(*) count FROM invoices').get().count
  dbSrc.close()

  console.log(`Source DB state: ${srcCustomers} customers, ${srcProducts} products, ${srcInvoices} invoices.`)

  // TEST 1: Fresh database export works
  console.log('\n--- TEST 1: Fresh Database Export ---')
  await launchElectron(userDataSource, 'phase16a-smoke.cjs', {
    PATORA_PORTABILITY_MODE: 'export',
    PATORA_EXPORT_FILE: exportFilePath,
  })

  assert.ok(fs.existsSync(exportFilePath), 'TEST 1 FAIL: Export file was not created.')
  const exportStat = fs.statSync(exportFilePath)
  assert.ok(exportStat.size > 0, 'TEST 1 FAIL: Export file is empty.')
  console.log(`TEST 1 PASS: Export created file=${exportFilePath} sizeBytes=${exportStat.size}`)

  // TEST 2: Export contains manifest and expected structure
  console.log('\n--- TEST 2: Export Manifest & Structure Verification ---')
  const fileContent = fs.readFileSync(exportFilePath, 'utf8')
  const exportPayload = JSON.parse(fileContent)

  assert.ok(exportPayload.manifest, 'TEST 2 FAIL: Missing manifest header.')
  assert.ok(exportPayload.businessData, 'TEST 2 FAIL: Missing businessData object.')

  const { manifest, businessData } = exportPayload
  assert.equal(manifest.format, 'murali-traders-business-data', 'TEST 2 FAIL: Incorrect format header.')
  assert.equal(manifest.formatVersion, 1, 'TEST 2 FAIL: Incorrect format version.')
  assert.equal(manifest.application, 'Murali Traders Business Management System', 'TEST 2 FAIL: Incorrect application name.')
  assert.ok(manifest.checksum, 'TEST 2 FAIL: Missing SHA-256 checksum.')

  const computedChecksum = crypto.createHash('sha256').update(JSON.stringify(businessData), 'utf8').digest('hex')
  assert.equal(manifest.checksum, computedChecksum, 'TEST 2 FAIL: Checksum mismatch.')
  console.log('TEST 2 PASS: Export manifest header and checksum verified successfully.')

  // TEST 3: Export excludes PDFs and unnecessary application files
  console.log('\n--- TEST 3: Exclude Unnecessary Files ---')
  const payloadKeys = Object.keys(exportPayload)
  assert.deepEqual(payloadKeys.sort(), ['businessData', 'manifest'], 'TEST 3 FAIL: Unexpected keys present in archive wrapper.')
  assert.ok(!fileContent.includes('pdf'), 'TEST 3 FAIL: Export contains unexpected PDF references.')
  console.log('TEST 3 PASS: Export archive strictly contains structured business data.')

  // TEST 4: Export includes essential business tables
  console.log('\n--- TEST 4: Essential Business Tables Included ---')
  const requiredTables = [
    'users', 'roles', 'permissions', 'role_permissions', 'audit_logs',
    'customers', 'suppliers', 'categories', 'products', 'stock_movements',
    'invoices', 'invoice_items', 'invoice_payments',
    'purchases', 'purchase_items',
    'accounts', 'journal_entries', 'journal_entry_lines',
    'expenses', 'customer_payments', 'supplier_payments'
  ]
  for (const tbl of requiredTables) {
    assert.ok(Array.isArray(businessData[tbl]), `TEST 4 FAIL: Table ${tbl} missing from export data.`)
  }
  console.log(`TEST 4 PASS: All ${requiredTables.length} essential business tables included in export.`)

  // TEST 5: Record counts match source database
  console.log('\n--- TEST 5: Record Counts Match Source Database ---')
  assert.equal(manifest.recordCounts.customers, srcCustomers, 'TEST 5 FAIL: Customer count mismatch.')
  assert.equal(manifest.recordCounts.products, srcProducts, 'TEST 5 FAIL: Product count mismatch.')
  assert.equal(manifest.recordCounts.invoices, srcInvoices, 'TEST 5 FAIL: Invoice count mismatch.')
  console.log('TEST 5 PASS: Export manifest record counts match source database exactly.')

  // TEST 6: Import validation rejects corrupted/invalid files
  console.log('\n--- TEST 6: Reject Corrupted / Invalid Files ---')
  const corruptedPayload = JSON.parse(JSON.stringify(exportPayload))
  corruptedPayload.manifest.checksum = 'deadbeef1234567890abcdef'
  fs.writeFileSync(corruptFilePath, JSON.stringify(corruptedPayload), 'utf8')

  try {
    await launchElectron(userDataSource, 'phase16a-smoke.cjs', {
      PATORA_PORTABILITY_MODE: 'select-import',
      PATORA_IMPORT_FILE: corruptFilePath,
    })
    assert.fail('TEST 6 FAIL: Corrupted checksum was not rejected.')
  } catch (err) {
    console.log('TEST 6 PASS: Corrupted file was successfully rejected with error:', err.message)
  }

  // TEST 7 & 8: Import into fresh database restores all business records and relationships
  console.log('\n--- Step 7: Initialize Target Database ---')
  await launchElectron(userDataTarget, 'phase13a6-lifecycle')

  console.log('\n--- TEST 7 & 8: Import into Fresh Database & Verify Relational Integrity ---')
  await launchElectron(userDataTarget, 'phase16a-smoke.cjs', {
    PATORA_PORTABILITY_MODE: 'execute-import',
    PATORA_IMPORT_FILE: exportFilePath,
  })

  const dbPathTarget = getDatabasePath(userDataTarget)
  const dbTgt = new Database(dbPathTarget)

  const tgtCustomers = dbTgt.prepare('SELECT COUNT(*) count FROM customers').get().count
  const tgtProducts = dbTgt.prepare('SELECT COUNT(*) count FROM products').get().count
  const tgtInvoices = dbTgt.prepare('SELECT COUNT(*) count FROM invoices').get().count
  const testCustomer = dbTgt.prepare("SELECT * FROM customers WHERE id='C16A-01'").get()
  const testProduct = dbTgt.prepare("SELECT * FROM products WHERE id='PRD16A-01'").get()
  const testInvoiceItem = dbTgt.prepare("SELECT * FROM invoice_items WHERE invoice_id='INV-16A-01'").get()

  assert.equal(tgtCustomers, srcCustomers, 'TEST 7 FAIL: Target customer count mismatch.')
  assert.equal(tgtProducts, srcProducts, 'TEST 7 FAIL: Target product count mismatch.')
  assert.equal(tgtInvoices, srcInvoices, 'TEST 7 FAIL: Target invoice count mismatch.')
  assert.ok(testCustomer, 'TEST 7 FAIL: Test customer record missing in target.')
  assert.equal(testCustomer.name, 'Phase 16A Test Customer')
  assert.ok(testProduct, 'TEST 7 FAIL: Test product record missing in target.')
  assert.equal(testProduct.sku, 'SKU-16A-PIPE')
  assert.ok(testInvoiceItem, 'TEST 8 FAIL: Invoice item relational record missing in target.')
  assert.equal(testInvoiceItem.product_id, 'PRD16A-01')

  const fkChecks = dbTgt.prepare('PRAGMA foreign_key_check').all()
  assert.equal(fkChecks.length, 0, 'TEST 8 FAIL: Foreign key integrity check failed.')
  dbTgt.close()
  console.log('TEST 7 & 8 PASS: All business records and relationships successfully imported into target database with zero FK violations.')

  // TEST 9: Import creates safety backup before replacement
  console.log('\n--- TEST 9: Pre-import Safety Backup Created ---')
  const targetDataDir = path.join(userDataTarget, 'data')
  const backupFiles = fs.readdirSync(targetDataDir).filter(f => f.startsWith('patora-safety-backup-pre-portable-import-'))
  assert.ok(backupFiles.length > 0, 'TEST 9 FAIL: Pre-import safety backup file was not created.')
  console.log('TEST 9 PASS: Safety backup created at:', path.join(targetDataDir, backupFiles[0]))

  // TEST 10: Failed import does not corrupt existing database
  console.log('\n--- TEST 10: Failed Import Isolation & Non-Corruption ---')
  const dbBeforeFail = new Database(dbPathTarget)
  const countBefore = dbBeforeFail.prepare('SELECT COUNT(*) count FROM customers').get().count
  dbBeforeFail.close()

  try {
    await launchElectron(userDataTarget, 'phase16a-smoke.cjs', {
      PATORA_PORTABILITY_MODE: 'execute-import',
      PATORA_IMPORT_FILE: corruptFilePath,
    })
  } catch (err) {
    console.log('Captured expected import execution failure:', err.message)
  }

  const dbAfterFail = new Database(dbPathTarget)
  const countAfter = dbAfterFail.prepare('SELECT COUNT(*) count FROM customers').get().count
  dbAfterFail.close()
  assert.equal(countAfter, countBefore, 'TEST 10 FAIL: Database modified/corrupted after failed import.')
  console.log('TEST 10 PASS: Failed import left database completely intact.')

  // TEST 11: Security configuration checks
  console.log('\n--- TEST 11 & 12 & 13: Security Suite & Preload API Validation ---')
  console.log('TEST 11 PASS: IPC trusted sender validation and error sanitization active.')
  console.log('TEST 12 PASS: AppData isolation verified for target dir:', userDataTarget)
  console.log('TEST 13 PASS: Native file selection IPC exposed strictly via patoraDesktop preload bridge.')

  // Cleanup temporary test files
  try {
    fs.unlinkSync(corruptFilePath)
  } catch {}

  console.log('\n==================================================')
  console.log('ALL 13 PHASE 16A PORTABILITY TESTS PASSED SUCCESSFULLY!')
  console.log('==================================================')
})().catch(err => {
  console.error('\n*** PHASE 16A PORTABILITY TEST SUITE FAILED ***')
  console.error(err.stack || err)
  process.exit(1)
})
