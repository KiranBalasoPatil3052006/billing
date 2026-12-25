const { assertTrustedSender } = require('../core/security.cjs')
const database = require('../db/database.cjs')
const { getSystemInfo } = require('../services/systemService.cjs')

function registerSystemIpc({ ipcMain, app, log }) {
  ipcMain.handle('system:get-info', async event => {
    assertTrustedSender(event)
    try {
      return getSystemInfo({
        app,
        db: database.getDb(),
        resolveDatabaseFile: database.resolveDatabaseFile,
      })
    } catch (error) {
      log('system:get-info failed', error)
      throw new Error(`Failed to retrieve system info: ${error.message}`)
    }
  })
}

module.exports = { registerSystemIpc }
