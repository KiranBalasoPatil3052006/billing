const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const projectRoot = path.resolve(__dirname, '../../..')
const executable = path.resolve(process.env.PATORA_INSTALLED_EXE || path.join(projectRoot, '.phase13a6b-verified-install', 'Patora Business Suite.exe'))
const run = path.resolve(process.env.PATORA_BASELINE_USER_DATA || path.join(projectRoot, `.phase13a6-1.0.0-installed-baseline-${Date.now()}`))
const startupLog = path.join(run, 'logs', 'patora.log')
const sqlitePath = path.join(run, 'data', 'patora.sqlite')
const timeoutMs = Number(process.env.PATORA_BASELINE_TIMEOUT_MS || 120000)

fs.mkdirSync(run, { recursive: true })

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const observedStage = () => {
  if (!fs.existsSync(startupLog)) return 'process started; waiting for logs/patora.log'
  const lines = fs.readFileSync(startupLog, 'utf8').trim().split(/\r?\n/).filter(Boolean)
  return lines.at(-1) || 'logs/patora.log exists; waiting for startup entry'
}

async function waitForStartup(child, label) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (fs.existsSync(startupLog) && fs.existsSync(sqlitePath)) {
      console.log(`[${label}] startup evidence confirmed: ${startupLog}; ${sqlitePath}`)
      return
    }
    if (child.exitCode !== null) throw new Error(`[${label}] exited before startup evidence; last stage: ${observedStage()}`)
    await sleep(100)
  }
  throw new Error(`[${label}] startup timeout; last observed stage: ${observedStage()}`)
}

function launch(label, phase) {
  const environment = { ...process.env, PATORA_SMOKE: '1', PATORA_SMOKE_PHASE: phase, PATORA_USER_DATA: run }
  delete environment.ELECTRON_RUN_AS_NODE
  return new Promise((resolve, reject) => {
    const child = spawn(executable, [`--patora-user-data=${run}`], {
      cwd: path.dirname(executable),
      env: environment,
      stdio: 'inherit',
      windowsHide: true,
    })
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      try { child.kill() } catch {}
      reject(new Error(`[${label}] hard timeout; last observed stage: ${observedStage()}`))
    }, timeoutMs)
    child.once('error', error => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      reject(new Error(`[${label}] launch failed after ${observedStage()}: ${error.stack || error}`))
    })
    child.once('exit', (code, signal) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (code !== 0) reject(new Error(`[${label}] exited code=${code} signal=${signal}; last observed stage: ${observedStage()}`))
      else resolve()
    })
    waitForStartup(child, label).catch(error => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try { child.kill() } catch {}
      reject(error)
    })
  })
}

function readBaseline() {
  const Database = require('better-sqlite3')
  const db = new Database(sqlitePath, { readonly: true })
  const one = table => db.prepare(`SELECT COUNT(*) count FROM ${table}`).get().count
  const q = sql => db.prepare(sql).get()
  const result = {
    sqlitePath,
    users: one('users'), customers: one('customers'), suppliers: one('suppliers'), products: one('products'),
    invoices: one('invoices'), invoicePayments: one('invoice_payments'), purchases: one('purchases'), supplierPayments: one('supplier_payments'),
    invoiceCancelAudit: q("SELECT COUNT(*) count FROM audit_logs WHERE event='invoice.cancel'").count,
    purchaseCancelAudit: q("SELECT COUNT(*) count FROM audit_logs WHERE event='purchase.cancel'").count,
    stockMovements: one('stock_movements'), accounting: q('SELECT COALESCE(SUM(debit),0) debit, COALESCE(SUM(credit),0) credit FROM journal_entry_lines'),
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
  return result
}

;(async () => {
  if (!fs.existsSync(executable)) throw new Error(`Installed executable not found: ${executable}`)
  console.log(`BASELINE executable=${executable}`)
  console.log(`BASELINE isolated user data=${run}`)
  await launch('lifecycle', 'phase13a6-lifecycle')
  const lifecycle = readBaseline()
  await launch('restart/verify', 'phase13a6-verify')
  const persisted = readBaseline()
  console.log(`BASELINE_LIFECYCLE ${JSON.stringify(lifecycle)}`)
  console.log(`BASELINE_PERSISTENCE ${JSON.stringify(persisted)}`)
})().catch(error => {
  console.error(`BASELINE BLOCKED ${error.stack || error}`)
  process.exitCode = 1
})
