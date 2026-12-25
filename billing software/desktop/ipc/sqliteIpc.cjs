const { BrowserWindow, dialog } = require('electron')
const { assertTrustedSender } = require('../core/security.cjs')
const database = require('../db/database.cjs')
const { backupDatabase, restoreDatabase } = require('../db/backup.cjs')

function registerSqliteIpc({ ipcMain, app, getDatabaseDriver, reopenDatabase, log }) {
  ipcMain.handle('sqlite:execute', (event, command) => {
    assertTrustedSender(event)
    try {
      database.run(command)
      return { ok: true }
    } catch (error) {
      log('sqlite execute failed', error)
      throw new Error('The local database could not save this change.')
    }
  })

  ipcMain.handle('sqlite:query', (event, command) => {
    assertTrustedSender(event)
    try {
      return database.query(command)
    } catch (error) {
      log('sqlite query failed', error)
      throw new Error('The local database could not be read.')
    }
  })

  ipcMain.handle('sqlite:transaction', (event, commands) => {
    assertTrustedSender(event)
    try {
      database.transaction(commands)
      return { ok: true }
    } catch (error) {
      log('sqlite transaction rolled back', error)
      throw new Error('This operation could not be completed and was rolled back.')
    }
  })

  ipcMain.on('sqlite:sync-query', (event, command) => {
    try {
      assertTrustedSender(event)
      event.returnValue = { ok: true, data: database.query(command) }
    } catch (error) {
      log('sqlite sync query failed', error)
      event.returnValue = {
        ok: false,
        error: error.message === 'Untrusted renderer.' ? 'Untrusted renderer.' : 'The local database could not be read.',
      }
    }
  })

  ipcMain.on('sqlite:sync-execute', (event, command) => {
    try {
      assertTrustedSender(event)
      database.run(command)
      event.returnValue = { ok: true, data: true }
    } catch (error) {
      log('sqlite sync execute failed', error)
      event.returnValue = {
        ok: false,
        error:
          error.message === 'Untrusted renderer.'
            ? 'Untrusted renderer.'
            : 'The local database could not save this change.',
      }
    }
  })

  ipcMain.on('sqlite:sync-begin', event => {
    try {
      assertTrustedSender(event)
      database.beginTransaction()
      event.returnValue = { ok: true, data: true }
    } catch (error) {
      log('sqlite sync begin failed', error)
      event.returnValue = { ok: false, error: 'The local database could not start this operation.' }
    }
  })

  ipcMain.on('sqlite:sync-commit', event => {
    try {
      assertTrustedSender(event)
      database.commitTransaction()
      event.returnValue = { ok: true, data: true }
    } catch (error) {
      log('sqlite sync commit failed', error)
      event.returnValue = { ok: false, error: 'The local database could not commit this operation.' }
    }
  })

  ipcMain.on('sqlite:sync-rollback', event => {
    try {
      assertTrustedSender(event)
      database.rollbackTransaction()
      event.returnValue = { ok: true, data: true }
    } catch (error) {
      log('sqlite sync rollback failed', error)
      event.returnValue = { ok: false, error: 'The local database could not roll back this operation.' }
    }
  })

  ipcMain.handle('sqlite:backup', async (event, customPath) => {
    assertTrustedSender(event)
    try {
      if (customPath !== undefined && customPath !== null && app?.isPackaged && process.env.PATORA_SMOKE !== '1') {
        throw new Error('Custom backup path is not permitted in packaged builds.')
      }
      const win = BrowserWindow.fromWebContents(event.sender)
      return await backupDatabase({
        app,
        db: database.getDb(),
        dialog,
        win,
        customPath,
        log,
      })
    } catch (error) {
      log('sqlite backup failed', error)
      throw new Error(`Database backup failed: ${error.message}`)
    }
  })

  ipcMain.handle('sqlite:restore', async (event, customPath) => {
    assertTrustedSender(event)
    try {
      if (customPath !== undefined && customPath !== null && app?.isPackaged && process.env.PATORA_SMOKE !== '1') {
        throw new Error('Custom restore path is not permitted in packaged builds.')
      }
      const win = BrowserWindow.fromWebContents(event.sender)
      return await restoreDatabase({
        app,
        db: database.getDb(),
        Database: getDatabaseDriver(),
        resolveDatabaseFile: database.resolveDatabaseFile,
        openDatabase: reopenDatabase,
        closeDatabase: database.closeDatabase,
        dialog,
        win,
        customPath,
        log,
      })
    } catch (error) {
      log('sqlite restore failed', error)
      throw new Error(`Database restore failed: ${error.message}`)
    }
  })
}

module.exports = { registerSqliteIpc }
