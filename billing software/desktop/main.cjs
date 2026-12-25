const { app, BrowserWindow, ipcMain, dialog, session } = require('electron')
const path = require('node:path')
const fs = require('node:fs')

const { createLogger, installProcessLogging } = require('./core/logger.cjs')
const { configureSecurity, isAllowedRendererUrl } = require('./core/security.cjs')
const database = require('./db/database.cjs')
const { registerAllIpcHandlers } = require('./ipc/index.cjs')
const licensingManager = require('./licensing/licensing-manager.cjs')
const heartbeatManager = require('./licensing/heartbeat-manager.cjs')

const isSmokeAllowed = !app.isPackaged
const smokeArgument = isSmokeAllowed
  ? process.argv.find(argument => argument.startsWith('--patora-smoke='))
  : null
if (smokeArgument) {
  process.env.PATORA_SMOKE = '1'
  process.env.PATORA_SMOKE_PHASE = smokeArgument.slice('--patora-smoke='.length)
}

const userDataArgument = !app.isPackaged
  ? process.argv.find(argument => argument.startsWith('--patora-user-data='))
  : null
if (userDataArgument) {
  const requestedUserData = userDataArgument.slice('--patora-user-data='.length)
  if (!path.isAbsolute(requestedUserData)) {
    throw new Error('The --patora-user-data validation path must be absolute.')
  }
  process.env.PATORA_USER_DATA = requestedUserData
  app.setName('Murali Traders')
  app.setPath('userData', path.resolve(requestedUserData))
} else {
  app.setName('Murali Traders')
  app.setPath('userData', path.join(app.getPath('appData'), 'Murali Traders'))
}

const rendererEntryPath = path.join(__dirname, '../dist/index.html')
configureSecurity({ isPackaged: app.isPackaged, rendererEntryPath })

const { log } = createLogger(app)
installProcessLogging(app, log)

let isQuitting = false
let mainWindow = null

// Enforce single instance for normal desktop usage (skip during automated smoke tests)
const isSmokeRun = process.env.PATORA_SMOKE === '1'
const gotSingleInstanceLock = isSmokeRun ? true : app.requestSingleInstanceLock()
if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })
}

let DatabaseDriver = null

function openAppDatabase() {
  return database.openDatabase({ app, Database: DatabaseDriver, log })
}

const SMOKE_PHASE_MAP = {
  'phase16d-offline-access': 'phase16d-smoke.cjs',
  'phase16c-activation-ui': 'phase16c-smoke.cjs',
  'phase16b-cloud-foundation': 'phase16b-smoke.cjs',
  'phase16a': 'phase16a-smoke.cjs',
  'phase13a6-lifecycle': 'phase13a6-lifecycle-smoke.cjs',
  'phase13a6-verify': 'phase13a6-verify-smoke.cjs',
  'phase13a6-diagnostic': 'phase13a6-packaged-diagnostic.cjs',
  'purchase-cancellation': 'phase12-5-cancellation-electron-smoke.cjs',
  'purchase': 'phase12-5-electron-purchase-smoke.cjs',
  'payment-cancellation': 'phase12-4-electron-payment-cancellation-smoke.cjs',
  'billing': 'phase12-3-electron-billing-smoke.cjs',
}

function resolveSmokeFile(phase) {
  if (phase && phase.endsWith('.cjs')) return path.basename(phase)
  return SMOKE_PHASE_MAP[phase] || 'phase12-2-electron-smoke.cjs'
}

function installCspHeaders() {
  const isStrict = app.isPackaged || isSmokeRun
  const cspValue = isStrict
    ? "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
    : "default-src 'self' http://127.0.0.1:8443 http://localhost:8443; script-src 'self' 'unsafe-inline' 'unsafe-eval' http://127.0.0.1:8443 http://localhost:8443; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: http://127.0.0.1:8443 http://localhost:8443; font-src 'self' data:; connect-src 'self' http://127.0.0.1:8443 http://localhost:8443 ws://127.0.0.1:8443 ws://localhost:8443; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const responseHeaders = { ...(details.responseHeaders || {}) }
    responseHeaders['Content-Security-Policy'] = [cspValue]
    callback({ responseHeaders })
  })
}

function attachSmokeRunner(win) {
  win.webContents.on('console-message', details =>
    console.log(`RENDERER_CONSOLE ${details.level} ${details.sourceId}:${details.lineNumber} ${details.message}`)
  )
  win.webContents.once('did-finish-load', async () => {
    try {
      const phase = process.env.PATORA_SMOKE_PHASE || ''
      log(
        `smoke dispatcher reached phase=${phase || 'unset'} argv=${JSON.stringify(process.argv)} electronRunAsNode=${process.env.ELECTRON_RUN_AS_NODE || ''}`
      )
      const smokeFile = resolveSmokeFile(phase)
      const smoke = require(path.join(__dirname, '..', 'tests', 'desktop', 'smoke', smokeFile))
      const result = await smoke({ win, db: database.getDb(), app })
      const prefix = phase.startsWith('phase13a6-') ? 'PHASE13A6_LIFECYCLE' : 'PHASE12.2_ELECTRON_SMOKE'
      const output = `${prefix} ${JSON.stringify(result)}`
      console.log(output)
      log(`smoke result ${output}`)
      app.quit()
    } catch (error) {
      log('smoke dispatcher failed', error)
      console.error(`PHASE12.2_ELECTRON_SMOKE_FAIL ${error.stack || error}`)
      app.exit(1)
    }
  })
}

function createWindow() {
  const iconPath = path.join(__dirname, '../assets/murali-traders-icon.ico')
  const win = new BrowserWindow({
    title: 'Murali Traders | Business Management System',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    backgroundColor: '#F6F8FA',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  win.once('ready-to-show', () => {
    if (!win.isDestroyed()) win.show()
  })

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedRendererUrl(url)) event.preventDefault()
  })
  win.webContents.on('will-redirect', (event, url) => {
    if (!isAllowedRendererUrl(url)) event.preventDefault()
  })
  win.webContents.once('did-finish-load', () => log('renderer load result=success'))
  win.webContents.on('did-fail-load', (_event, code, description, url) => {
    log(`renderer load result=failed code=${code} description=${description} url=${url}`)
    if (isSmokeRun) {
      console.log(`RENDERER_LOAD_FAIL ${code} ${description} ${url}`)
    }
  })
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null
  })

  if (app.isPackaged || isSmokeRun) {
    win.loadFile(rendererEntryPath)
  } else {
    win.loadURL('http://127.0.0.1:8443')
  }

  if (isSmokeRun) {
    attachSmokeRunner(win)
  }

  mainWindow = win
  return win
}

registerAllIpcHandlers({
  ipcMain,
  app,
  getDatabaseDriver: () => DatabaseDriver,
  reopenDatabase: openAppDatabase,
  log,
})

if (gotSingleInstanceLock) {
  app.whenReady().then(() => {
    app.setAppUserModelId('com.muralitraders.businesssuite')
    installCspHeaders()
    const applicationVersion = require('../package.json').version
    const databaseFile = database.resolveDatabaseFile(app)
    log(
      `startup app.isPackaged=${app.isPackaged} execPath=${process.execPath} resourcesPath=${process.resourcesPath} electron=${process.versions.electron} node=${process.versions.node} app=${applicationVersion} platform=${process.platform} arch=${process.arch} userData=${app.getPath('userData')} appData=${app.getPath('appData')} databaseDirectory=${path.dirname(databaseFile)} database=${databaseFile}`
    )
    try {
      DatabaseDriver = require('better-sqlite3')
      log(`native sqlite module load result=success version=${require('better-sqlite3/package.json').version}`)
      openAppDatabase()
      createWindow()

      licensingManager
        .initializeLicenseState({ app, userDataPath: app.getPath('userData'), logger: log })
        .then(() => {
          if (!isQuitting) {
            heartbeatManager.startHeartbeat({ app, userDataPath: app.getPath('userData'), logger: log })
          }
        })
        .catch(err => {
          log('background licensing initialization warning', err)
        })
    } catch (error) {
      if (!DatabaseDriver) log('native sqlite module load result=failed', error)
      log('startup failed', error)
      dialog.showErrorBox(
        'Murali Traders Business Management System',
        'The local database could not be initialized. Your data was not changed.'
      )
      app.quit()
    }
  })

  app.on('activate', () => {
    if (!isQuitting && BrowserWindow.getAllWindows().length === 0 && DatabaseDriver && database.getDb()) {
      createWindow()
    }
  })
}

app.on('will-quit', () => log(`will-quit exitCode=${process.exitCode ?? 0}`))
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
app.on('before-quit', () => {
  isQuitting = true
  try {
    heartbeatManager.stopHeartbeat()
  } catch {}
  database.closeDatabase()
})
