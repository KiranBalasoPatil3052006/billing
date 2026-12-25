const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const assert = require('node:assert/strict')
const Database = require('better-sqlite3')

const root = path.resolve(__dirname, '../../..')
const muraliExe = path.join(root, '.phase13a7-installed-app', 'Murali Traders Business Management System.exe')
const patoraExe = path.join(root, '.phase13a7-installed-app', 'Patora Business Suite.exe')
const exePath = fs.existsSync(muraliExe) ? muraliExe : (fs.existsSync(patoraExe) ? patoraExe : null)

const userData = path.join(require('node:os').tmpdir(), `patora-phase14f-userdata-${Date.now()}`)
const testExcelFile = path.join(root, 'assets', 'Murali_Traders_Product_List.xlsx')
const sqlitePath = path.join(userData, 'data', 'patora.sqlite')
const TIMEOUT = 120000

fs.mkdirSync(userData, { recursive: true })

function launchSmoke(phaseScript) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE
    env.PATORA_SMOKE = '1'
    env.PATORA_SMOKE_PHASE = phaseScript
    env.PATORA_USER_DATA = userData
    env.MURALI_TEST_EXCEL = testExcelFile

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
  console.log('=== PHASE 14F PRODUCT EXCEL IMPORT AUTOMATED VERIFICATION SUITE ===')
  console.log('User Data Dir: ', userData)
  console.log('Test Excel File:', testExcelFile)

  // Step 1: Initialize DB & Lifecycle
  console.log('\n--- Step 1: Initialize Database & Run Lifecycle ---')
  await launchSmoke('phase13a6-lifecycle')

  // Step 2: Run Product Import Smoke Test via Renderer & IPC
  console.log('\n--- Step 2: Test Excel Parsing, Preview, Validation & Import ---')
  await launchSmoke('phase14f-smoke.cjs')

  // Step 3: Direct SQLite Database Verification
  console.log('\n--- Step 3: Direct SQLite Database & Stock Movement Audit ---')
  const muraliSql = path.join(userData, 'data', 'murali-traders.sqlite')
  const patoraSql = path.join(userData, 'data', 'patora.sqlite')
  const activeSqlitePath = fs.existsSync(muraliSql) ? muraliSql : patoraSql
  const db = new Database(activeSqlitePath, { readonly: true })
  
  const totalProducts = db.prepare('SELECT COUNT(*) count FROM products').get().count
  const giPipesCount = db.prepare("SELECT COUNT(*) count FROM products WHERE category='gi_pipes'").get().count
  const msTubesCount = db.prepare("SELECT COUNT(*) count FROM products WHERE category='ms_tubes'").get().count
  const pvcPipesCount = db.prepare("SELECT COUNT(*) count FROM products WHERE category='pvc_pipes'").get().count
  const importedMovements = db.prepare("SELECT COUNT(*) count FROM stock_movements WHERE reference='OPENING_STOCK'").get().count
  const totalStockQty = db.prepare("SELECT COALESCE(SUM(stock), 0) total FROM products").get().total
  const totalMovementQty = db.prepare("SELECT COALESCE(SUM(quantity), 0) total FROM stock_movements WHERE reference='OPENING_STOCK'").get().total
  const auditLogsCount = db.prepare("SELECT COUNT(*) count FROM audit_logs WHERE event='product.import'").get().count
  const safetyBackups = fs.readdirSync(path.join(userData, 'data')).filter(f => f.includes('pre-import'))
  const migrationVersion = db.prepare('SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1').get().version

  db.close()

  console.log('\n========================================')
  console.log('Total Products in Database:  ', totalProducts)
  console.log('GI Pipes Category Count:     ', giPipesCount)
  console.log('MS Tubes Category Count:     ', msTubesCount)
  console.log('PVC Pipes Category Count:    ', pvcPipesCount)
  console.log('Opening Stock Movements:     ', importedMovements)
  console.log('Total Product Stock Qty:     ', totalStockQty)
  console.log('Total Movement Qty:          ', totalMovementQty)
  console.log('Audit Log Records:           ', auditLogsCount)
  console.log('Pre-Import Safety Backups:   ', safetyBackups.length)
  console.log('Schema Migration Version:    ', migrationVersion)
  console.log('========================================')

  assert(totalProducts >= 21, 'Product import failed to populate database!')
  assert(importedMovements >= 20, 'Stock movements missing for imported products!')
  assert(totalStockQty >= 1800, 'Product stock quantities inconsistent!')
  assert(totalStockQty === totalMovementQty + 9, 'Stock quantities and movement totals mismatch!')
  assert(safetyBackups.length >= 1, 'Pre-import safety backup missing!')
  assert(migrationVersion >= 2, 'Migration version error!')

  // Step 4: Test App Restart Persistence
  console.log('\n--- Step 4: Verify App Restart Persistence ---')
  await launchSmoke('phase13a6-verify')

  console.log('\n========================================')
  console.log('PHASE14F_PRODUCT_IMPORT: PASS')
  console.log('========================================')
})().catch(err => {
  console.error('\n========================================')
  console.error('PHASE14F_PRODUCT_IMPORT: BLOCKED')
  console.error('Error:', err.message || err)
  console.error('========================================')
  process.exit(1)
})
