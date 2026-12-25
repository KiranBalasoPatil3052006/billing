const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

function getSystemInfo({ app, db, resolveDatabaseFile }) {
  const dbPath = resolveDatabaseFile(app)
  let sqliteVersion = 'N/A'
  let migrationVersion = 0

  if (db) {
    try {
      sqliteVersion = db.prepare('SELECT sqlite_version() as v').get().v
    } catch {}
    try {
      const row = db.prepare('SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1').get()
      if (row && typeof row.version === 'number') migrationVersion = row.version
    } catch {}
  }

  const dbSize = fs.existsSync(dbPath) ? fs.statSync(dbPath).size : 0

  return {
    app: {
      name: app.getName(),
      version: app.getVersion(),
    },
    runtime: {
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      node: process.versions.node,
    },
    system: {
      platform: process.platform,
      release: os.release(),
      arch: process.arch,
    },
    database: {
      sqliteVersion,
      path: dbPath,
      folder: path.dirname(dbPath),
      filename: path.basename(dbPath),
      exists: fs.existsSync(dbPath),
      sizeBytes: dbSize,
      migrationVersion,
    },
    paths: {
      userData: app.getPath('userData'),
    },
  }
}

module.exports = {
  getSystemInfo,
}
