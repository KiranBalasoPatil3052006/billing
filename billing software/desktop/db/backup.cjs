const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { SUPPORTED_SCHEMA_VERSION } = require('./migrations.cjs')

const SQLITE_MAGIC_HEADER = Buffer.from('SQLite format 3\0', 'utf8')
const MAX_SAFETY_BACKUPS = 5

function removeSidecars(dbFile) {
  for (const suffix of ['-wal', '-shm', '-journal']) {
    const sidecar = `${dbFile}${suffix}`
    try {
      if (fs.existsSync(sidecar)) fs.unlinkSync(sidecar)
    } catch {}
  }
}

function pruneSafetyBackups(dataDir) {
  try {
    const files = fs
      .readdirSync(dataDir)
      .filter(f => f.startsWith('patora-safety-backup-') && f.endsWith('.sqlite'))
      .map(f => {
        const full = path.join(dataDir, f)
        return { full, mtime: fs.statSync(full).mtimeMs }
      })
      .sort((a, b) => b.mtime - a.mtime)
    for (const stale of files.slice(MAX_SAFETY_BACKUPS)) {
      try {
        fs.unlinkSync(stale.full)
      } catch {}
    }
  } catch {}
}

function verifyBackupFile(backupPath, Database) {
  if (!backupPath || typeof backupPath !== 'string') {
    throw new Error('Selected backup file path is invalid.')
  }
  if (!fs.existsSync(backupPath)) throw new Error('Selected backup file does not exist.')
  const stat = fs.statSync(backupPath)
  if (!stat.isFile()) throw new Error('Selected backup path is not a file.')
  if (stat.size < 100) throw new Error('Selected backup file is empty or truncated.')

  const buffer = Buffer.alloc(16)
  let fd = null
  try {
    fd = fs.openSync(backupPath, 'r')
    const bytesRead = fs.readSync(fd, buffer, 0, 16, 0)
    if (bytesRead < 16 || !buffer.equals(SQLITE_MAGIC_HEADER)) {
      throw new Error('Selected file is not a valid SQLite database.')
    }
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd)
      } catch {}
    }
  }

  let testDb
  try {
    testDb = new Database(backupPath, { readonly: true, fileMustExist: true })
    const check = testDb.pragma('integrity_check', { simple: true })
    if (check !== 'ok') throw new Error(`Database integrity check failed: ${check}`)

    const fkCheck = testDb.pragma('foreign_key_check')
    if (Array.isArray(fkCheck) && fkCheck.length > 0) {
      throw new Error(`Database foreign key check failed (${fkCheck.length} violations).`)
    }

    const migrationTable = testDb
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='schema_migrations'")
      .get()
    if (!migrationTable) {
      throw new Error('Selected database is missing required schema_migrations table.')
    }
    const migrations = testDb.prepare('SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1').get()
    if (!migrations || typeof migrations.version !== 'number' || migrations.version < 1) {
      throw new Error('Selected database has an invalid schema version.')
    }
    if (migrations.version > SUPPORTED_SCHEMA_VERSION) {
      throw new Error(
        `Backup schema version (${migrations.version}) is newer than supported version (${SUPPORTED_SCHEMA_VERSION}).`
      )
    }
  } finally {
    try {
      testDb?.close()
    } catch {}
  }
}

async function backupDatabase({ app, db, dialog, win, customPath, log }) {
  if (!db) throw new Error('Local database is not open.')

  let destPath = customPath
  if (destPath !== undefined && destPath !== null) {
    if (typeof destPath !== 'string' || !path.isAbsolute(destPath)) {
      throw new Error('Backup destination path must be absolute.')
    }
  } else {
    const now = new Date().toISOString().split('T')[0]
    const saveResult = await dialog.showSaveDialog(win || undefined, {
      title: 'Save Database Backup',
      defaultPath: `Murali-Traders-Backup-${now}.sqlite`,
      filters: [{ name: 'SQLite Database Backup', extensions: ['sqlite', 'db'] }],
    })
    if (saveResult.canceled || !saveResult.filePath) return { canceled: true }
    destPath = saveResult.filePath
  }

  destPath = path.resolve(destPath)
  fs.mkdirSync(path.dirname(destPath), { recursive: true })

  const currentDbFile = db.name ? path.resolve(db.name) : null
  if (currentDbFile && destPath.toLowerCase() === currentDbFile.toLowerCase()) {
    throw new Error('Backup destination cannot overwrite the active database file.')
  }

  const tmpDest = `${destPath}.tmp.${crypto.randomUUID()}`
  if (typeof log === 'function') log(`sqlite backup starting dest=${destPath}`)
  try {
    await db.backup(tmpDest)
    const stat = fs.statSync(tmpDest)
    if (!stat || stat.size === 0) throw new Error('Backup file creation failed or produced an empty file.')
    fs.renameSync(tmpDest, destPath)
    if (typeof log === 'function') log(`sqlite backup completed dest=${destPath} sizeBytes=${stat.size}`)
    return { canceled: false, path: destPath, sizeBytes: stat.size, timestamp: new Date().toISOString() }
  } catch (error) {
    try {
      if (fs.existsSync(tmpDest)) fs.unlinkSync(tmpDest)
    } catch {}
    throw error
  }
}

async function restoreDatabase({
  app,
  db,
  Database,
  resolveDatabaseFile,
  openDatabase,
  closeDatabase,
  dialog,
  win,
  customPath,
  log,
}) {
  if (!db) throw new Error('Local database is not open.')
  if (!Database) throw new Error('Database driver is not available.')

  let backupPath = customPath
  if (backupPath !== undefined && backupPath !== null) {
    if (typeof backupPath !== 'string' || !path.isAbsolute(backupPath)) {
      throw new Error('Backup file path must be absolute.')
    }
  } else {
    const openResult = await dialog.showOpenDialog(win || undefined, {
      title: 'Select SQLite Database Backup to Restore',
      filters: [{ name: 'SQLite Database Backup', extensions: ['sqlite', 'db'] }],
      properties: ['openFile'],
    })
    if (openResult.canceled || !openResult.filePaths.length) return { canceled: true }
    backupPath = openResult.filePaths[0]
  }

  backupPath = path.resolve(backupPath)
  const currentDbFile = path.resolve(db.name || resolveDatabaseFile(app))
  if (backupPath.toLowerCase() === currentDbFile.toLowerCase()) {
    throw new Error('Cannot restore the active database file onto itself.')
  }

  verifyBackupFile(backupPath, Database)

  if (!customPath && win) {
    const confirm = await dialog.showMessageBox(win, {
      type: 'warning',
      buttons: ['Restore & Relaunch', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
      title: 'Confirm Database Restoration',
      message:
        'Restoring a database backup will overwrite your current business data.\n\nA safety backup of your current database will be automatically created before restoration.\n\nDo you want to proceed?',
    })
    if (confirm.response !== 0) return { canceled: true }
  }

  const dataDir = path.join(app.getPath('userData'), 'data')
  fs.mkdirSync(dataDir, { recursive: true })
  const safetyBackupPath = path.join(dataDir, `patora-safety-backup-${Date.now()}.sqlite`)
  if (typeof log === 'function') log(`creating safety backup before restore path=${safetyBackupPath}`)
  await db.backup(safetyBackupPath)
  pruneSafetyBackups(dataDir)

  const tempRestorePath = `${currentDbFile}.restore-${crypto.randomUUID()}`
  fs.copyFileSync(backupPath, tempRestorePath)

  closeDatabase()
  try {
    removeSidecars(currentDbFile)
    fs.renameSync(tempRestorePath, currentDbFile)
    openDatabase()
    if (typeof log === 'function') log(`database restored successfully from=${backupPath} to=${currentDbFile}`)
  } catch (error) {
    try {
      if (fs.existsSync(tempRestorePath)) fs.unlinkSync(tempRestorePath)
    } catch {}
    // Attempt automatic rollback to safety backup
    try {
      removeSidecars(currentDbFile)
      if (fs.existsSync(safetyBackupPath)) {
        fs.copyFileSync(safetyBackupPath, currentDbFile)
      }
      openDatabase()
      if (typeof log === 'function') log(`database restore failed and rolled back to=${safetyBackupPath}`, error)
    } catch (rollbackError) {
      if (typeof log === 'function') log('database restore rollback failed', rollbackError)
    }
    throw error
  }

  if (process.env.PATORA_SMOKE !== '1' && !customPath && app.isPackaged) {
    setImmediate(() => {
      app.relaunch()
      app.quit()
    })
  }

  return { canceled: false, restored: true, path: backupPath, safetyBackup: safetyBackupPath }
}

module.exports = {
  backupDatabase,
  restoreDatabase,
  verifyBackupFile,
  removeSidecars,
}
