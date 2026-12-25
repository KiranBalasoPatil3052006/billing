const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { SUPPORTED_SCHEMA_VERSION } = require('./migrations.cjs')

const MAX_PORTABLE_FILE_BYTES = 100 * 1024 * 1024 // 100 MB

// Ordered parent-first for inserts; delete in reverse order.
const PORTABLE_TABLES = [
  'users',
  'roles',
  'permissions',
  'role_permissions',
  'audit_logs',
  'customers',
  'suppliers',
  'categories',
  'products',
  'stock_movements',
  'invoices',
  'invoice_items',
  'invoice_payments',
  'purchases',
  'purchase_items',
  'accounts',
  'journal_entries',
  'journal_entry_lines',
  'expenses',
  'customer_payments',
  'supplier_payments',
  'settings',
  'employees',
]

const OPTIONAL_V4_TABLES = new Set(['settings', 'employees'])
const PORTABLE_TABLE_SET = new Set(PORTABLE_TABLES)

function getExistingTableSet(db) {
  const rows = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()
  return new Set(rows.map(r => r.name))
}

function getAllowedColumns(db, table) {
  const rows = db.prepare(`PRAGMA table_info("${table}")`).all()
  return new Set(rows.map(r => r.name))
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function validatePortableFile(filePath) {
  if (!filePath || typeof filePath !== 'string') {
    throw new Error('Import file path is required.')
  }
  if (!fs.existsSync(filePath)) throw new Error('Selected import file does not exist.')
  const stat = fs.statSync(filePath)
  if (!stat.isFile()) throw new Error('Selected import path is not a file.')
  if (stat.size === 0) throw new Error('Selected import file is empty.')
  if (stat.size > MAX_PORTABLE_FILE_BYTES) {
    throw new Error('Selected import file exceeds the 100 MB safety limit.')
  }

  const content = fs.readFileSync(filePath, 'utf8')
  let payload
  try {
    payload = JSON.parse(content)
  } catch {
    throw new Error('Selected file is not a valid JSON structure.')
  }

  if (!isPlainObject(payload) || !isPlainObject(payload.manifest) || !isPlainObject(payload.businessData)) {
    throw new Error('Selected file is missing required manifest or business data.')
  }

  const { manifest, businessData } = payload
  if (manifest.format !== 'murali-traders-business-data') {
    throw new Error('Unrecognized export format header.')
  }
  if (!Number.isInteger(manifest.formatVersion) || manifest.formatVersion !== 1) {
    throw new Error(`Unsupported export format version: ${String(manifest.formatVersion)}`)
  }
  if (
    manifest.schemaVersion !== undefined &&
    (!Number.isInteger(manifest.schemaVersion) ||
      manifest.schemaVersion < 1 ||
      manifest.schemaVersion > SUPPORTED_SCHEMA_VERSION)
  ) {
    throw new Error(`Unsupported export schema version: ${String(manifest.schemaVersion)}`)
  }
  if (typeof manifest.checksum !== 'string' || !/^[0-9a-f]{64}$/i.test(manifest.checksum)) {
    throw new Error('Export file is missing a valid SHA-256 integrity checksum.')
  }

  const dataJson = JSON.stringify(businessData)
  const expectedChecksum = crypto.createHash('sha256').update(dataJson, 'utf8').digest('hex')
  if (manifest.checksum.toLowerCase() !== expectedChecksum.toLowerCase()) {
    throw new Error('Export file integrity validation failed (checksum mismatch).')
  }

  for (const key of Object.keys(businessData)) {
    if (!PORTABLE_TABLE_SET.has(key)) {
      throw new Error(`Export file contains unexpected table "${key}".`)
    }
    const rows = businessData[key]
    if (!Array.isArray(rows) || rows.some(row => !isPlainObject(row))) {
      throw new Error(`Export file contains invalid row data for table "${key}".`)
    }
  }

  return payload
}

function validateCellValue(value, table, column) {
  if (value === null || value === undefined) return null
  if (typeof value === 'string') return value
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error(`Invalid numeric value in table "${table}", column "${column}".`)
    }
    return value
  }
  throw new Error(`Unsupported value type in table "${table}", column "${column}".`)
}

async function exportBusinessData({ app, db, dialog, win, customPath, log }) {
  if (!db) throw new Error('Local database is not open.')
  if (db.inTransaction) {
    throw new Error('Cannot export business data while a database transaction is active.')
  }

  let destPath = customPath
  if (destPath !== undefined && destPath !== null) {
    if (typeof destPath !== 'string' || !path.isAbsolute(destPath)) {
      throw new Error('Export destination path must be absolute.')
    }
  } else {
    const now = new Date().toISOString().split('T')[0]
    const saveResult = await dialog.showSaveDialog(win || undefined, {
      title: 'Export Business Data',
      defaultPath: `Murali-Traders-Data-${now}.mtdata`,
      filters: [{ name: 'Murali Traders Data (*.mtdata)', extensions: ['mtdata'] }],
    })
    if (saveResult.canceled || !saveResult.filePath) return { canceled: true }
    destPath = saveResult.filePath
  }

  destPath = path.resolve(destPath)
  if (!destPath.endsWith('.mtdata')) destPath = `${destPath}.mtdata`

  const existingTables = getExistingTableSet(db)
  const businessData = {}
  const recordCounts = {}

  let schemaVersion = SUPPORTED_SCHEMA_VERSION
  db.transaction(() => {
    for (const table of PORTABLE_TABLES) {
      if (!existingTables.has(table)) {
        if (OPTIONAL_V4_TABLES.has(table)) continue
        throw new Error(`Required table "${table}" is missing from the local database.`)
      }
      const rows = db.prepare(`SELECT * FROM "${table}"`).all()
      businessData[table] = rows
      recordCounts[table] = rows.length
    }
    schemaVersion =
      db.prepare('SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1').get()?.version ||
      SUPPORTED_SCHEMA_VERSION
  })()

  const dataJson = JSON.stringify(businessData)
  const checksum = crypto.createHash('sha256').update(dataJson, 'utf8').digest('hex')
  const appVersion = app && typeof app.getVersion === 'function' ? app.getVersion() : require('../../package.json').version

  const manifest = {
    format: 'murali-traders-business-data',
    formatVersion: 1,
    application: 'Murali Traders Business Management System',
    applicationVersion: appVersion,
    exportedAt: new Date().toISOString(),
    schemaVersion,
    recordCounts,
    checksum,
  }

  const payload = { manifest, businessData }
  fs.mkdirSync(path.dirname(destPath), { recursive: true })
  const tempFile = path.join(path.dirname(destPath), `.temp-export-${crypto.randomUUID()}.mtdata.tmp`)

  try {
    fs.writeFileSync(tempFile, JSON.stringify(payload, null, 2), 'utf8')
    const tmpStat = fs.statSync(tempFile)
    if (!tmpStat || tmpStat.size === 0) throw new Error('Export file creation failed or produced an empty file.')
    fs.renameSync(tempFile, destPath)
  } catch (error) {
    try {
      if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile)
    } catch {}
    throw error
  }

  const stat = fs.statSync(destPath)
  if (typeof log === 'function') {
    log(`business-data:export completed dest=${destPath} sizeBytes=${stat.size} tables=${Object.keys(businessData).length}`)
  }
  return {
    canceled: false,
    path: destPath,
    sizeBytes: stat.size,
    recordCounts,
    timestamp: manifest.exportedAt,
    manifest,
  }
}

async function selectBusinessDataImport({ dialog, win, customPath }) {
  let filePath = customPath
  if (filePath !== undefined && filePath !== null) {
    if (typeof filePath !== 'string' || !path.isAbsolute(filePath)) {
      throw new Error('Import file path must be absolute.')
    }
  } else {
    const openResult = await dialog.showOpenDialog(win || undefined, {
      title: 'Select Business Data File to Import',
      filters: [{ name: 'Murali Traders Data (*.mtdata)', extensions: ['mtdata'] }],
      properties: ['openFile'],
    })
    if (openResult.canceled || !openResult.filePaths.length) return { canceled: true }
    filePath = openResult.filePaths[0]
  }

  const { manifest, businessData } = validatePortableFile(filePath)
  const recordSummary = {}
  for (const table of PORTABLE_TABLES) {
    if (Array.isArray(businessData[table])) {
      recordSummary[table] = businessData[table].length
    }
  }

  return {
    canceled: false,
    filePath: path.resolve(filePath),
    manifest,
    recordSummary,
    exportedAt: manifest.exportedAt,
  }
}

async function executeBusinessDataImport({ app, db, payloadArg, log }) {
  if (!db) throw new Error('Local database is not open.')
  if (db.inTransaction) {
    throw new Error('Cannot import business data while a database transaction is active.')
  }

  const filePath = typeof payloadArg === 'string' ? payloadArg : payloadArg?.filePath
  if (!filePath || typeof filePath !== 'string' || !path.isAbsolute(filePath)) {
    throw new Error('A valid absolute import file path is required.')
  }

  const { businessData } = validatePortableFile(filePath)
  const existingTables = getExistingTableSet(db)

  // Validate all table columns against live SQLite PRAGMA table_info allowlist BEFORE mutating anything
  const tablePlans = []
  for (const table of PORTABLE_TABLES) {
    if (!existingTables.has(table)) continue
    const rows = businessData[table] || []
    if (rows.length === 0) {
      tablePlans.push({ table, cols: [], rows: [] })
      continue
    }
    const allowedColumns = getAllowedColumns(db, table)
    const columnSet = new Set()
    for (const row of rows) {
      for (const col of Object.keys(row)) {
        if (!allowedColumns.has(col)) {
          throw new Error(`Import file contains disallowed column "${col}" for table "${table}".`)
        }
        columnSet.add(col)
      }
    }
    const cols = Array.from(columnSet)
    if (cols.length === 0) {
      throw new Error(`Import file contains empty row objects for table "${table}".`)
    }
    tablePlans.push({ table, cols, rows })
  }

  const dataDir = path.join(app.getPath('userData'), 'data')
  fs.mkdirSync(dataDir, { recursive: true })
  const safetyBackupPath = path.join(dataDir, `patora-safety-backup-pre-portable-import-${Date.now()}.sqlite`)
  if (typeof log === 'function') log(`creating safety backup before business data import path=${safetyBackupPath}`)
  await db.backup(safetyBackupPath)

  const importedCounts = {}
  const tablesToClear = tablePlans.map(p => p.table).reverse()

  db.pragma('foreign_keys = OFF')
  try {
    db.transaction(() => {
      for (const table of tablesToClear) {
        db.prepare(`DELETE FROM "${table}"`).run()
      }

      for (const { table, cols, rows } of tablePlans) {
        importedCounts[table] = 0
        if (!rows.length) continue
        const quotedCols = cols.map(c => `"${c}"`).join(', ')
        const placeholders = cols.map(() => '?').join(', ')
        const stmt = db.prepare(`INSERT INTO "${table}" (${quotedCols}) VALUES (${placeholders})`)
        for (const row of rows) {
          const values = cols.map(c => validateCellValue(row[c], table, c))
          stmt.run(...values)
          importedCounts[table]++
        }
      }

      // Check FK integrity INSIDE the transaction so violations trigger automatic rollback!
      const fkCheck = db.pragma('foreign_key_check')
      if (Array.isArray(fkCheck) && fkCheck.length > 0) {
        throw new Error(`Relational foreign key integrity check failed (${fkCheck.length} violations).`)
      }
    })()
  } finally {
    db.pragma('foreign_keys = ON')
  }

  if (typeof log === 'function') {
    log(`business-data:import-execute completed successfully from=${filePath} safetyBackup=${safetyBackupPath}`)
  }
  return {
    success: true,
    safetyBackupPath,
    importedCounts,
  }
}

module.exports = {
  PORTABLE_TABLES,
  validatePortableFile,
  exportBusinessData,
  selectBusinessDataImport,
  executeBusinessDataImport,
}
