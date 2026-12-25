const { BrowserWindow, dialog } = require('electron')
const { assertTrustedSender } = require('../core/security.cjs')
const database = require('../db/database.cjs')
const { selectImportFile, parseProductExcel, executeProductImport } = require('../services/importService.cjs')

function registerImportIpc({ ipcMain, app, log }) {
  ipcMain.handle('import:select-file', async event => {
    assertTrustedSender(event)
    try {
      const win = BrowserWindow.fromWebContents(event.sender)
      return await selectImportFile({ dialog, win })
    } catch (error) {
      log('import:select-file failed', error)
      throw new Error(`File selection failed: ${error.message}`)
    }
  })

  ipcMain.handle('import:parse-excel', async (event, filePath) => {
    assertTrustedSender(event)
    try {
      return parseProductExcel({ db: database.getDb(), filePath, log })
    } catch (error) {
      log('import:parse-excel failed', error)
      throw new Error(`Failed to parse Excel file: ${error.message}`)
    }
  })

  ipcMain.handle('import:execute-products', async (event, payload) => {
    assertTrustedSender(event)
    try {
      return await executeProductImport({ app, db: database.getDb(), payload, log })
    } catch (error) {
      log('import:execute-products transaction rolled back', error)
      throw new Error(`Product import failed and was rolled back: ${error.message}`)
    }
  })
}

module.exports = { registerImportIpc }
