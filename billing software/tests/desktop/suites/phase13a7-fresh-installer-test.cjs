const fs = require('node:fs')
const crypto = require('node:crypto')
const path = require('node:path')
const { spawn, execSync } = require('node:child_process')
const assert = require('node:assert/strict')

const root = path.resolve(__dirname, '../../..')
const muraliInstaller = path.join(root, '.phase13a6b-verified-final', 'Murali-Traders-Business-Management-System-1.0.0-verified.exe')
const patoraInstaller = path.join(root, '.phase13a6b-verified-final', 'Patora-Business-Suite-1.0.0-verified.exe')
const installer = fs.existsSync(muraliInstaller) ? muraliInstaller : patoraInstaller
const installDir = path.join(root, '.phase13a7-installed-app')
const userData = path.join(require('node:os').tmpdir(), `patora-phase13a7-userdata-${Date.now()}`)
const logFile = path.join(userData, 'logs', 'patora.log')
const muraliSqlite = path.join(userData, 'data', 'murali-traders.sqlite')
const patoraSqlite = path.join(userData, 'data', 'patora.sqlite')
const sqlitePath = fs.existsSync(muraliSqlite) ? muraliSqlite : patoraSqlite
const TIMEOUT = 120000

function sha256(filePath) {
  const hash = crypto.createHash('sha256')
  hash.update(fs.readFileSync(filePath))
  return hash.digest('hex')
}

;(async () => {
  if (!fs.existsSync(installer)) {
    throw new Error(`Installer not found: ${installer}`)
  }

  const installerHash = sha256(installer)
  console.log(`[Phase 13A.7] Installer SHA256: ${installerHash}`)

  // Clean install directory if exists
  if (fs.existsSync(installDir)) {
    fs.rmSync(installDir, { recursive: true, force: true })
  }
  fs.mkdirSync(installDir, { recursive: true })

  console.log(`[Phase 13A.7] Installing silently to: ${installDir}`)
  execSync(`"${installer}" /S /D=${installDir}`, { stdio: 'inherit' })

  // Allow silent installer process time to extract
  await new Promise(r => setTimeout(r, 3000))

  const muraliInstalledExe = path.join(installDir, 'Murali Traders Business Management System.exe')
  const patoraInstalledExe = path.join(installDir, 'Patora Business Suite.exe')
  const installedExe = fs.existsSync(muraliInstalledExe) ? muraliInstalledExe : patoraInstalledExe
  const appAsar = path.join(installDir, 'resources', 'app.asar')

  if (!fs.existsSync(installedExe)) {
    throw new Error(`Installed EXE not found: ${installedExe}`)
  }
  if (!fs.existsSync(appAsar)) {
    throw new Error(`Installed app.asar not found: ${appAsar}`)
  }

  const installedExeHash = sha256(installedExe)
  const appAsarHash = sha256(appAsar)

  console.log(`[Phase 13A.7] Installed EXE Path:   ${installedExe}`)
  console.log(`[Phase 13A.7] Installed EXE SHA256: ${installedExeHash}`)
  console.log(`[Phase 13A.7] app.asar SHA256:       ${appAsarHash}`)

  fs.mkdirSync(userData, { recursive: true })

  function launch(label, phase) {
    return new Promise((resolve, reject) => {
      const env = { ...process.env }
      delete env.ELECTRON_RUN_AS_NODE
      env.PATORA_SMOKE = '1'
      env.PATORA_SMOKE_PHASE = phase
      env.PATORA_USER_DATA = userData

      const child = spawn(installedExe, [`--patora-user-data=${userData}`], {
        cwd: path.dirname(installedExe),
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

  console.log('--- PHASE 1: LIFECYCLE ---')
  await launch('lifecycle', 'phase13a6-lifecycle')

  console.log('--- PHASE 2: RESTART VERIFY ---')
  await launch('restart-verify', 'phase13a6-verify')

  console.log('--- DIRECT SQLITE AUDIT ---')
  const Database = require('better-sqlite3')
  const activeSqlitePath = fs.existsSync(muraliSqlite) ? muraliSqlite : patoraSqlite
  const db = new Database(activeSqlitePath, { readonly: true })
  const one = table => db.prepare(`SELECT COUNT(*) count FROM ${table}`).get().count
  const q = sql => db.prepare(sql).get()

  const audit = {
    sqlitePath,
    users: one('users'),
    customers: one('customers'),
    suppliers: one('suppliers'),
    products: one('products'),
    invoices: one('invoices'),
    invoicePayments: one('invoice_payments'),
    purchases: one('purchases'),
    supplierPayments: one('supplier_payments'),
    invoiceCancelAudit: q("SELECT COUNT(*) count FROM audit_logs WHERE event='invoice.cancel'").count,
    purchaseCancelAudit: q("SELECT COUNT(*) count FROM audit_logs WHERE event='purchase.cancel'").count,
    stockMovements: one('stock_movements'),
    accounting: q('SELECT COALESCE(SUM(debit),0) debit, COALESCE(SUM(credit),0) credit FROM journal_entry_lines'),
    migration: q('SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1').version,
    ids: {
      owner: q('SELECT id FROM users ORDER BY rowid LIMIT 1').id,
      customer: q("SELECT id FROM customers WHERE name='Phase 13A6 Customer'").id,
      supplier: q("SELECT id FROM suppliers WHERE name='Phase 13A6 Supplier'").id,
      product: q("SELECT id FROM products WHERE sku='PHASE13A6-SKU'").id,
      invoice: q('SELECT id FROM invoices ORDER BY rowid LIMIT 1').id,
      purchase: q('SELECT id FROM purchases ORDER BY rowid LIMIT 1').id,
    },
  }
  db.close()

  console.log('SQLITE AUDIT RESULT:', JSON.stringify(audit, null, 2))

  assert.equal(audit.users, 1)
  assert.ok(audit.customers >= 1)
  assert.ok(audit.suppliers >= 1)
  assert.equal(audit.products, 1)
  assert.equal(audit.invoices, 2)
  assert.equal(audit.purchases, 1)
  assert.equal(audit.accounting.debit, audit.accounting.credit)
  assert.equal(audit.invoiceCancelAudit, 1)
  assert.equal(audit.purchaseCancelAudit, 1)
  assert.ok(audit.migration >= 2)

  console.log('\n========================================')
  console.log('Installer SHA256:     ', installerHash)
  console.log('Installed EXE Path:   ', installedExe)
  console.log('Installed EXE SHA256: ', installedExeHash)
  console.log('app.asar SHA256:       ', appAsarHash)
  console.log('SQLite Path:           ', activeSqlitePath)
  console.log('Migration Version:     ', audit.migration)
  console.log('Users (Admin):         ', audit.users)
  console.log('Customers / Suppliers: ', `${audit.customers} / ${audit.suppliers}`)
  console.log('Products / Stock:      ', `${audit.products} (Stock Movements: ${audit.stockMovements})`)
  console.log('Invoices / Payments:   ', `${audit.invoices} / ${audit.invoicePayments}`)
  console.log('Purchases / Payments:  ', `${audit.purchases} / ${audit.supplierPayments}`)
  console.log('Accounting Totals:     ', `Debit: ${audit.accounting.debit}, Credit: ${audit.accounting.credit}`)
  console.log('Audit Counts:          ', `Invoice Cancel: ${audit.invoiceCancelAudit}, Purchase Cancel: ${audit.purchaseCancelAudit}`)
  console.log('========================================')
  console.log('PHASE13A7_INSTALLED_BASELINE: PASS')
  console.log('========================================')
})().catch(err => {
  console.error('\n========================================')
  console.error('PHASE13A7_INSTALLED_BASELINE: BLOCKED')
  console.error('Error:', err.message || err)
  console.error('========================================')
  process.exit(1)
})
