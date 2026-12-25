const { BrowserWindow, dialog } = require('electron')
const { assertTrustedSender } = require('../core/security.cjs')
const { exportCsv, exportExcel, exportPdf } = require('../services/exportService.cjs')

function assertCustomPathAllowed(app, customPath) {
  if (customPath !== undefined && customPath !== null && app?.isPackaged && process.env.PATORA_SMOKE !== '1') {
    throw new Error('Custom export path is not permitted in packaged builds.')
  }
}

function registerExportIpc({ ipcMain, app, log }) {
  ipcMain.handle('export:csv', async (event, payload) => {
    assertTrustedSender(event)
    try {
      assertCustomPathAllowed(app, payload?.customPath)
      const win = BrowserWindow.fromWebContents(event.sender)
      return await exportCsv({ dialog, win, payload, log })
    } catch (error) {
      log('export:csv failed', error)
      throw new Error(`CSV export failed: ${error.message}`)
    }
  })

  ipcMain.handle('export:excel', async (event, payload) => {
    assertTrustedSender(event)
    try {
      assertCustomPathAllowed(app, payload?.customPath)
      const win = BrowserWindow.fromWebContents(event.sender)
      return await exportExcel({ dialog, win, payload, log })
    } catch (error) {
      log('export:excel failed', error)
      throw new Error(`Excel export failed: ${error.message}`)
    }
  })

  ipcMain.handle('export:pdf', async (event, payload) => {
    assertTrustedSender(event)
    try {
      assertCustomPathAllowed(app, payload?.customPath)
      const win = BrowserWindow.fromWebContents(event.sender)
      return await exportPdf({ BrowserWindow, dialog, win, payload, log })
    } catch (error) {
      log('export:pdf failed', error)
      throw new Error(`PDF export failed: ${error.message}`)
    }
  })
}

module.exports = { registerExportIpc }
