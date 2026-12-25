/* Comprehensive Deep Backend, Licensing & Mock Cloud HTTP API Test Suite.
 * Uses only isolated temporary directories under os.tmpdir() — never touches %APPDATA%. */
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')
const Database = require('better-sqlite3')

const { SUPPORTED_SCHEMA_VERSION } = require('../../../desktop/db/migrations.cjs')
const dbModule = require('../../../desktop/db/database.cjs')
const backup = require('../../../desktop/db/backup.cjs')
const portability = require('../../../desktop/db/portability.cjs')
const exportService = require('../../../desktop/services/exportService.cjs')
const importService = require('../../../desktop/services/importService.cjs')
const cloudConfig = require('../../../desktop/licensing/cloud-config.cjs')
const cloudApi = require('../../../desktop/licensing/cloud-api.cjs')
const licenseState = require('../../../desktop/licensing/license-state.cjs')
const accessPolicy = require('../../../desktop/licensing/license-access-policy.cjs')
const licensingManager = require('../../../desktop/licensing/licensing-manager.cjs')
const heartbeatManager = require('../../../desktop/licensing/heartbeat-manager.cjs')

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'patora-deep-backend-'))
let passed = 0
const results = []

async function check(name, fn) {
  try {
    await fn()
    passed++
    results.push({ name, ok: true })
    console.log(`PASS: ${name}`)
  } catch (err) {
    results.push({ name, ok: false, error: err.message })
    console.error(`FAIL: ${name}\n  ${err.stack || err.message}`)
  }
}

async function runAll() {
  const dbUserData = path.join(tmpRoot, 'userdata-db')
  fs.mkdirSync(dbUserData, { recursive: true })
  const fakeApp = {
    getPath: name => (name === 'userData' ? dbUserData : tmpRoot),
    getVersion: () => '1.0.0',
    relaunch: () => {},
    quit: () => {},
  }

  // 1. Migrations v1 -> v4, tables, columns, indexes, stock_movements duplicates
  await check('Migrations v1..v4 create tables, bank columns, 8 indexes, and allow repeat stock movements', () => {
    const db = dbModule.openDatabase({ app: fakeApp, Database })
    const ver = db.prepare('SELECT MAX(version) AS v FROM schema_migrations').get().v
    assert.equal(ver, SUPPORTED_SCHEMA_VERSION)
    assert.equal(SUPPORTED_SCHEMA_VERSION, 4)

    const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name))
    for (const req of ['settings', 'employees', 'invoices', 'purchases', 'products', 'stock_movements', 'journal_entries', 'audit_logs']) {
      assert.ok(tables.has(req), `Missing table ${req}`)
    }

    const supCols = new Set(db.prepare('PRAGMA table_info(suppliers)').all().map(c => c.name))
    for (const col of ['bank_name', 'account_number', 'ifsc', 'upi_id']) {
      assert.ok(supCols.has(col), `Missing suppliers.${col}`)
    }

    const indexes = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='index'").all().map(r => r.name))
    for (const idx of [
      'idx_invoices_date', 'idx_invoices_customer',
      'idx_purchases_date', 'idx_purchases_supplier',
      'idx_stock_movements_product', 'idx_journal_entries_date',
      'idx_audit_logs_occurred_at', 'idx_users_username',
    ]) {
      assert.ok(indexes.has(idx), `Missing index ${idx}`)
    }

    // Repeat stock movement with same (product_id, reference, movement_type) must succeed in v4
    db.prepare('INSERT INTO products (id,name,sku,brand,category,unit,purchase_rate,selling_rate,mrp,gst_pct,stock,min_stock,max_stock,location,supplier,status,last_updated) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run('ITM-R1', 'Pipe 20mm', 'SKU-R1', 'Tata', 'gi_pipes', 'length', 100, 140, 150, 18, 10, 2, 50, 'A1', 'S1', 'active', '2026-01-01')
    db.prepare('INSERT INTO stock_movements (id,product_id,quantity,movement_type,reference,reason,occurred_at) VALUES (?,?,?,?,?,?,?)')
      .run('MOV-1', 'ITM-R1', -1, 'sale', 'INV-1', 'Line 1', '2026-01-01')
    db.prepare('INSERT INTO stock_movements (id,product_id,quantity,movement_type,reference,reason,occurred_at) VALUES (?,?,?,?,?,?,?)')
      .run('MOV-2', 'ITM-R1', -2, 'sale', 'INV-1', 'Line 2', '2026-01-01')
  })

  // 2. database.cjs security validation & literal safety
  await check('database.cjs allows SQL literals with --/drop/; and blocks injections, NaN, Infinity, sparse arrays, schema/audit tampering', () => {
    assert.doesNotThrow(() =>
      dbModule.validateCommand({ sql: "SELECT * FROM products WHERE name = 'Pipe -- 20mm; Drop shipping'", params: [] })
    )
    assert.throws(() => dbModule.validateCommand({ sql: 'SELECT * FROM products; DROP TABLE products', params: [] }))
    assert.throws(() => dbModule.validateCommand({ sql: 'SELECT * FROM products -- comment', params: [] }))
    assert.throws(() => dbModule.validateCommand({ sql: 'SELECT * FROM products /* comment */', params: [] }))
    assert.throws(() => dbModule.validateCommand({ sql: 'INSERT INTO schema_migrations VALUES (99)', params: [] }))
    assert.throws(() => dbModule.validateCommand({ sql: 'UPDATE audit_logs SET event = ?', params: ['x'] }))
    assert.throws(() => dbModule.validateCommand({ sql: 'DELETE FROM audit_logs WHERE id = ?', params: ['1'] }))
    assert.throws(() => dbModule.validateCommand({ sql: 'SELECT ?', params: [NaN] }))
    assert.throws(() => dbModule.validateCommand({ sql: 'SELECT ?', params: [Infinity] }))
    const sparse = []
    sparse[1] = 'x'
    assert.throws(() => dbModule.validateCommand({ sql: 'SELECT ?', params: sparse }))
    assert.throws(() => dbModule.validateCommand({ sql: 'SELECT ?', params: 'not-an-array' }))
  })

  // 3. Nested SAVEPOINT transactions
  await check('database.cjs supports nested SAVEPOINT rollback without losing outer writes', () => {
    dbModule.beginTransaction()
    dbModule.run({ sql: 'INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)', params: ['outer', '{"ok":true}', '2026-01-01'] })
    dbModule.beginTransaction()
    dbModule.run({ sql: 'INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)', params: ['inner', '{"ok":false}', '2026-01-01'] })
    dbModule.rollbackTransaction()
    dbModule.commitTransaction()
    const outer = dbModule.query({ sql: 'SELECT * FROM settings WHERE key = ?', params: ['outer'] })
    const inner = dbModule.query({ sql: 'SELECT * FROM settings WHERE key = ?', params: ['inner'] })
    assert.equal(outer.length, 1)
    assert.equal(inner.length, 0)
  })

  // 4. exportService CSV formula injection + XLSX XML hygiene & UTF-8 flag
  await check('exportService neutralizes CSV formulas (preserving negatives) and builds valid sanitized XLSX', () => {
    const csv = exportService.formatCsv(
      ['Name', 'Amount', 'Note'],
      [
        ['=CMD|calc', -123.45, '+SUM(A1)'],
        ['-HYPERLINK("x")', 50, '@evil'],
      ]
    )
    assert.ok(csv.includes("'=CMD|calc"))
    assert.ok(csv.includes('-123.45'))
    assert.ok(csv.includes("'+SUM(A1)"))
    assert.ok(csv.includes("'-HYPERLINK"))
    assert.ok(csv.includes("'@evil"))

    assert.equal(exportService.stripInvalidXmlChars('Hello\x00\x08\x1FWorld'), 'HelloWorld')
    assert.equal(exportService.sanitizeSheetName('Bad:Name/With\\*?[Chars]12345678901234567890').length, 31)

    const buf = exportService.generateXlsxBuffer(['Title', 'Qty', 'Active'], [['Pipe \x00 20mm ₹', 5, true]], 'Test:Sheet/1')
    assert.equal(buf.readUInt32LE(0), 0x04034b50) // PK\x03\x04
    const gpFlag = buf.readUInt16LE(6)
    assert.equal(gpFlag & 0x0800, 0x0800, 'Expected ZIP UTF-8 flag 0x0800')
    assert.ok(buf.toString('utf8').includes('t="b"'))
  })

  // 5. importService header mapping, parseNum, and real Excel fixture import
  await check('importService maps pipe/tube headers, parses Rs./commas, and imports real Murali_Traders_Product_List.xlsx', async () => {
    assert.equal(importService.mapHeader('HSN CODE'), 'hsn')
    assert.equal(importService.mapHeader('SUPPLIER NAME'), 'supplier')
    assert.equal(importService.mapHeader('DESCRIPTION'), 'description')
    assert.equal(importService.mapHeader('UNIT PRICE'), 'sellingRate')
    assert.equal(importService.mapHeader('MIN STOCK'), 'minStock')
    assert.equal(importService.mapHeader('MAX STOCK'), 'maxStock')
    assert.equal(importService.mapHeader('BIN'), 'location')
    assert.equal(importService.parseNum('Rs. 1,250.50'), 1250.5)
    assert.equal(importService.parseNum('0'), 0)

    const xlsxPath = path.resolve(__dirname, '../../../assets/Murali_Traders_Product_List.xlsx')
    assert.ok(fs.existsSync(xlsxPath), 'Fixture Excel file missing')
    const parsed = importService.parseProductExcel({ filePath: xlsxPath, db: dbModule.getDb() })
    assert.ok(parsed.totalRows > 0, 'Expected rows in product fixture')
    assert.ok(parsed.validCount > 0, 'Expected valid products in fixture')

    const importRes = await importService.executeProductImport({
      app: fakeApp,
      db: dbModule.getDb(),
      payload: { products: parsed.rows },
    })
    assert.equal(importRes.importedCount, parsed.validCount)

    // Re-importing same file must treat all rows as duplicates
    const second = importService.parseProductExcel({ filePath: xlsxPath, db: dbModule.getDb() })
    assert.equal(second.validCount, 0)
    assert.equal(second.duplicateCount, parsed.validCount)
  })

  // 6. backup.cjs atomic backup, validation, self-overwrite block, invalid magic rejection
  await check('backup.cjs creates verified SQLite backup and rejects self-overwrite / bad magic files', async () => {
    const db = dbModule.getDb()
    const dbFile = dbModule.resolveDatabaseFile(fakeApp)
    const dest = path.join(tmpRoot, 'backup-test.sqlite')
    const res = await backup.backupDatabase({ app: fakeApp, db, customPath: dest })
    assert.ok(res.sizeBytes > 0)
    assert.doesNotThrow(() => backup.verifyBackupFile(dest, Database))

    await assert.rejects(() => backup.backupDatabase({ app: fakeApp, db, customPath: dbFile }))

    const bogus = path.join(tmpRoot, 'bogus.sqlite')
    fs.writeFileSync(bogus, 'NOT A SQLITE DATABASE')
    assert.throws(() => backup.verifyBackupFile(bogus, Database))
  })

  // 7. portability.cjs export/import round-trip, checksum & column allowlist enforcement
  await check('portability.cjs round-trips .mtdata with settings/employees and rejects tampered checksum/columns', async () => {
    const db = dbModule.getDb()
    db.prepare('INSERT OR REPLACE INTO settings (key,value_json,updated_at) VALUES (?,?,?)').run('company', '{"name":"MT Test"}', '2026-01-01')
    db.prepare('INSERT OR REPLACE INTO employees (id,name,phone,role,department,joining_date,salary,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run('EMP-T1', 'Alice', '9876543210', 'Clerk', 'sales', '2026-01-01', 20000, 'active', '2026-01-01', '2026-01-01')

    const exportFile = path.join(tmpRoot, 'export.mtdata')
    const exp = await portability.exportBusinessData({ app: fakeApp, db, customPath: exportFile })
    assert.ok(exp.recordCounts.settings >= 1)
    assert.ok(exp.recordCounts.employees >= 1)

    const valid = portability.validatePortableFile(exportFile)
    assert.equal(valid.manifest.format, 'murali-traders-business-data')

    // Missing checksum must throw
    const raw = JSON.parse(fs.readFileSync(exportFile, 'utf8'))
    const noCheck = { manifest: { ...raw.manifest }, businessData: raw.businessData }
    delete noCheck.manifest.checksum
    const noCheckFile = path.join(tmpRoot, 'no-checksum.mtdata')
    fs.writeFileSync(noCheckFile, JSON.stringify(noCheck))
    assert.throws(() => portability.validatePortableFile(noCheckFile))

    // Bad SQL column name rejected inside executeBusinessDataImport without losing products
    const badColPayload = JSON.parse(JSON.stringify(raw))
    badColPayload.businessData.settings = [{ 'key; DROP TABLE products; --': 'x', value_json: '{}', updated_at: '2026-01-01' }]
    badColPayload.manifest.checksum = crypto.createHash('sha256').update(JSON.stringify(badColPayload.businessData), 'utf8').digest('hex')
    const badColFile = path.join(tmpRoot, 'bad-col.mtdata')
    fs.writeFileSync(badColFile, JSON.stringify(badColPayload))
    await assert.rejects(() => portability.executeBusinessDataImport({ app: fakeApp, db, payloadArg: badColFile }))
    assert.ok(db.prepare('SELECT COUNT(*) AS c FROM products').get().c > 0, 'Products must remain intact after failed import')

    // Valid import succeeds
    const imp = await portability.executeBusinessDataImport({ app: fakeApp, db, payloadArg: exportFile })
    assert.equal(imp.success, true)
    assert.equal(db.prepare("SELECT value_json FROM settings WHERE key='company'").get().value_json, '{"name":"MT Test"}')
  })

  // 8. cloud-config URL bypass rejection
  await check('cloud-config.cjs rejects spoofing URLs and HTTP in packaged mode', () => {
    assert.throws(() => cloudConfig.validateConfig('http://127.0.0.1.attacker.com', { isPackaged: false }))
    assert.throws(() => cloudConfig.validateConfig('http://127.0.0.1:9999', { isPackaged: true }))
    assert.equal(cloudConfig.validateConfig('http://127.0.0.1:9999', { isPackaged: false }), true)
    assert.equal(cloudConfig.validateConfig('https://example.com', { isPackaged: true }), true)
  })

  // 9. Licensing C1/C2/C3 + Mocked HTTP Cloud Server exercising ALL 6 endpoints
  await check('Licensing & Heartbeat work end-to-end against local mock cloud server (all 6 endpoints + C1/C2/C3)', async () => {
    const requests = []
    let nextValidateStatus = 'ACTIVE'
    let nextHeartbeatStatus = 'OK'

    const server = http.createServer((req, res) => {
      let body = ''
      req.on('data', chunk => { body += chunk })
      req.on('end', () => {
        const parsed = body ? JSON.parse(body) : {}
        requests.push({ method: req.method, url: req.url, body: parsed })
        res.setHeader('Content-Type', 'application/json')

        if (req.url === '/api/desktop/status') {
          return res.end(JSON.stringify({ ok: true, service: 'mock-cloud' }))
        }
        if (req.url === '/api/desktop/trial') {
          const ends = new Date(Date.now() + 10 * 86400000).toISOString()
          return res.end(JSON.stringify({ success: true, status: 'TRIAL', trialEndsAt: ends, daysRemaining: 10 }))
        }
        if (req.url === '/api/desktop/activate') {
          return res.end(JSON.stringify({
            success: true,
            status: 'ACTIVE',
            mode: 'PAID',
            licenseId: 'lic-1',
            subscriptionId: 'sub-1',
            expiresAt: new Date(Date.now() + 365 * 86400000).toISOString(),
          }))
        }
        if (req.url === '/api/desktop/validate') {
          return res.end(JSON.stringify({
            success: nextValidateStatus === 'ACTIVE',
            valid: nextValidateStatus === 'ACTIVE',
            status: nextValidateStatus,
            code: nextValidateStatus === 'ACTIVE' ? undefined : nextValidateStatus,
          }))
        }
        if (req.url === '/api/desktop/heartbeat') {
          return res.end(JSON.stringify({
            success: true,
            valid: nextHeartbeatStatus === 'OK',
            status: nextHeartbeatStatus,
            expiresAt: new Date(Date.now() + 365 * 86400000).toISOString(),
          }))
        }
        if (req.url === '/api/desktop/deactivate') {
          return res.end(JSON.stringify({ success: true, status: 'DEACTIVATED' }))
        }
        res.statusCode = 404
        res.end(JSON.stringify({ success: false, code: 'NOT_FOUND' }))
      })
    })

    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    const port = server.address().port
    const prevUrl = process.env.PATORA_CLOUD_URL
    process.env.PATORA_CLOUD_URL = `http://127.0.0.1:${port}`
    const licUserData = path.join(tmpRoot, 'userdata-lic')
    fs.mkdirSync(licUserData, { recursive: true })
    heartbeatManager.resetInternalStateForTesting()

    try {
      // status
      const st = await cloudApi.checkCloudStatus()
      assert.equal(st.ok, true)

      // trial
      const tr = await cloudApi.registerTrial({ deviceFingerprint: 'fp-test' })
      assert.equal(tr.ok, true)

      // activate
      const act = await licensingManager.activateLicenseKey({
        app: fakeApp,
        userDataPath: licUserData,
        activationKey: 'MT-AAAA-BBBB-CCCC-DDDD',
        logger: () => {},
      })
      assert.equal(act.success, true)
      assert.equal(act.state.status, 'ACTIVE')
      assert.equal(act.state.trialEndsAt, null)

      // C1: active paid license stays ACTIVE when online even if offlineGraceUntil is stale;
      // enters OFFLINE_GRACE when offline within grace; VERIFICATION_REQUIRED when offline past grace.
      const baseState = licenseState.loadLicenseState(licUserData)
      const expiredGraceState = {
        ...baseState,
        offlineGraceUntil: new Date(Date.now() - 86400000).toISOString(),
      }
      const pOnline = accessPolicy.resolveLicenseAccess({ ...expiredGraceState, cloudReachable: true })
      assert.equal(pOnline.accessState, 'ACTIVE')
      const pOfflineValid = accessPolicy.resolveLicenseAccess({
        ...baseState,
        offlineGraceUntil: new Date(Date.now() + 3 * 86400000).toISOString(),
        cloudReachable: false,
      })
      assert.equal(pOfflineValid.accessState, 'OFFLINE_GRACE')
      const pOfflineExpired = accessPolicy.resolveLicenseAccess({ ...expiredGraceState, cloudReachable: false })
      assert.equal(pOfflineExpired.accessState, 'VERIFICATION_REQUIRED')

      // C3: heartbeat refreshes grace window on OK
      const hb1 = await heartbeatManager.sendHeartbeat({ app: fakeApp, userDataPath: licUserData, logger: () => {} })
      assert.equal(hb1.success, true)
      const afterHb = licenseState.loadLicenseState(licUserData)
      assert.ok(new Date(afterHb.offlineGraceUntil).getTime() > Date.now())

      // C2: DEVICE_BLOCKED & USER_SUSPENDED via validate persist locally as BLOCKED
      nextValidateStatus = 'DEVICE_BLOCKED'
      const ref1 = await licensingManager.refreshLicenseStatus({ app: fakeApp, userDataPath: licUserData, logger: () => {} })
      assert.equal(ref1.success, false)
      assert.equal(licenseState.loadLicenseState(licUserData).licenseStatus, 'BLOCKED')

      // Re-activate then test heartbeat USER_SUSPENDED revocation
      nextValidateStatus = 'ACTIVE'
      await licensingManager.activateLicenseKey({
        app: fakeApp,
        userDataPath: licUserData,
        activationKey: 'MT-AAAA-BBBB-CCCC-DDDD',
        logger: () => {},
      })
      nextHeartbeatStatus = 'USER_SUSPENDED'
      await heartbeatManager.sendHeartbeat({ app: fakeApp, userDataPath: licUserData, logger: () => {} })
      assert.equal(licenseState.loadLicenseState(licUserData).licenseStatus, 'BLOCKED')

      // deactivate endpoint directly
      const deact = await cloudApi.deactivateDevice({ licenseKey: 'MT-AAAA-BBBB-CCCC-DDDD', deviceFingerprint: 'fp-test' })
      assert.equal(deact.ok, true)

      const seenUrls = new Set(requests.map(r => r.url))
      for (const ep of Object.values(cloudConfig.endpoints)) {
        assert.ok(seenUrls.has(ep), `Endpoint not exercised: ${ep}`)
      }
    } finally {
      if (prevUrl === undefined) delete process.env.PATORA_CLOUD_URL
      else process.env.PATORA_CLOUD_URL = prevUrl
      server.closeAllConnections?.()
      await new Promise(resolve => server.close(resolve))
      heartbeatManager.resetInternalStateForTesting()
    }
  })

  dbModule.closeDatabase()
  fs.rmSync(tmpRoot, { recursive: true, force: true })

  const failed = results.filter(r => !r.ok)
  console.log(`\nDEEP BACKEND SUMMARY: ${passed}/${results.length} passed, ${failed.length} failed`)
  if (failed.length > 0) process.exit(1)
}

runAll().catch(err => {
  console.error(err)
  fs.rmSync(tmpRoot, { recursive: true, force: true })
  process.exit(1)
})
