const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')

module.exports = async ({ db, app }) => {
  const userData = app.getPath('userData')
  const database = path.join(userData, 'data', 'patora.sqlite')
  const appAsar = path.join(process.resourcesPath, 'app.asar')
  const result = {
    diagnostic: true,
    appIsPackaged: app.isPackaged,
    electron: process.versions.electron,
    executablePath: process.execPath,
    resourcesPath: process.resourcesPath,
    appAsarExists: fs.existsSync(appAsar),
    userData,
    database,
    sqliteExists: fs.existsSync(database),
    electronRunAsNode: process.env.ELECTRON_RUN_AS_NODE || null,
    argv: process.argv,
    smokePhase: process.env.PATORA_SMOKE_PHASE || null,
    schemaVersion: db.prepare('SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1').get()?.version || 0,
    foreignKeys: db.pragma('foreign_keys', { simple: true }),
  }
  assert.equal(result.appIsPackaged, true)
  assert.equal(result.electron, '43.4.0')
  assert.equal(result.appAsarExists, true)
  assert.equal(result.sqliteExists, true)
  assert.equal(result.schemaVersion, 2)
  assert.equal(result.foreignKeys, 1)
  return result
}
