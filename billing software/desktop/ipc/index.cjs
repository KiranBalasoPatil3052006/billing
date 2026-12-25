const { registerSqliteIpc } = require('./sqliteIpc.cjs')
const { registerExportIpc } = require('./exportIpc.cjs')
const { registerImportIpc } = require('./importIpc.cjs')
const { registerPortabilityIpc } = require('./portabilityIpc.cjs')
const { registerLicensingIpc } = require('./licensingIpc.cjs')
const { registerSystemIpc } = require('./systemIpc.cjs')

function registerAllIpcHandlers({ ipcMain, app, getDatabaseDriver, reopenDatabase, log }) {
  registerSqliteIpc({ ipcMain, app, getDatabaseDriver, reopenDatabase, log })
  registerExportIpc({ ipcMain, app, log })
  registerImportIpc({ ipcMain, app, log })
  registerPortabilityIpc({ ipcMain, app, log })
  registerLicensingIpc({ ipcMain, app, log })
  registerSystemIpc({ ipcMain, app, log })
}

module.exports = { registerAllIpcHandlers }
