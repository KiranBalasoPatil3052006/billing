const { BrowserWindow, dialog } = require('electron')
const { assertTrustedSender } = require('../core/security.cjs')
const database = require('../db/database.cjs')
const {
  exportBusinessData,
  selectBusinessDataImport,
  executeBusinessDataImport,
} = require('../db/portability.cjs')

function assertCustomPathAllowed(app, customPath) {
  if (customPath !== undefined && customPath !== null && app?.isPackaged && process.env.PATORA_SMOKE !== '1') {
    throw new Error('Custom path is not permitted in packaged builds.')
  }
}

function registerPortabilityIpc({ ipcMain, app, log }) {
  ipcMain.handle('business-data:export', async (event, customPath) => {
    assertTrustedSender(event)
    try {
      assertCustomPathAllowed(app, customPath)
      const win = BrowserWindow.fromWebContents(event.sender)
      return await exportBusinessData({ app, db: database.getDb(), dialog, win, customPath, log })
    } catch (error) {
      log('business-data:export failed', error)
      throw new Error(`Business data export failed: ${error.message}`)
    }
  })

  ipcMain.handle('business-data:import-select', async (event, customPath) => {
    assertTrustedSender(event)
    try {
      assertCustomPathAllowed(app, customPath)
      const win = BrowserWindow.fromWebContents(event.sender)
      return await selectBusinessDataImport({ dialog, win, customPath })
    } catch (error) {
      log('business-data:import-select failed', error)
      throw new Error(`Import validation failed: ${error.message}`)
    }
  })

  ipcMain.handle('business-data:import-execute', async (event, payloadArg) => {
    assertTrustedSender(event)
    try {
      return await executeBusinessDataImport({ app, db: database.getDb(), payloadArg, log })
    } catch (error) {
      log('business-data:import-execute failed', error)
      throw new Error(`Business data import failed: ${error.message}`)
    }
  })
}

module.exports = { registerPortabilityIpc }
