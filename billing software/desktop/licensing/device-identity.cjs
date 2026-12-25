const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const crypto = require('node:crypto')

const APP_NAMESPACE = 'com.muralitraders.businesssuite'

function getAppVersion(app) {
  if (app && typeof app.getVersion === 'function') {
    const v = app.getVersion()
    if (v) return v
  }
  try {
    return require('../../package.json').version || '1.0.0'
  } catch {
    return '1.0.0'
  }
}

function getInstallationId(userDataPath) {
  if (!userDataPath) throw new Error('userDataPath is required for installation identity.')
  const idFilePath = path.join(userDataPath, 'installation-id.json')

  if (fs.existsSync(idFilePath)) {
    let content
    try {
      content = fs.readFileSync(idFilePath, 'utf8')
    } catch (err) {
      // Do not silently regenerate identity on transient permission/lock errors
      if (err && err.code !== 'ENOENT') throw err
    }

    if (content !== undefined) {
      try {
        const parsed = JSON.parse(content)
        if (parsed && typeof parsed.installationId === 'string' && parsed.installationId.length >= 10) {
          return parsed.installationId
        }
      } catch {
        // Corrupt JSON — fall through to regenerate safely
      }
    }
  }

  const newId = crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex')
  const payload = JSON.stringify(
    {
      schemaVersion: 1,
      installationId: newId,
      createdAt: new Date().toISOString(),
    },
    null,
    2
  )

  const tmpPath = `${idFilePath}.tmp.${crypto.randomUUID()}`
  fs.mkdirSync(path.dirname(idFilePath), { recursive: true })
  try {
    fs.writeFileSync(tmpPath, payload, 'utf8')
    fs.renameSync(tmpPath, idFilePath)
  } catch (error) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath)
    } catch {}
    throw error
  }
  return newId
}

function getDeviceFingerprint(userDataPath) {
  const installationId = getInstallationId(userDataPath)
  const platform = os.platform()
  const arch = os.arch()
  const hostname = os.hostname()

  const rawSeed = `${APP_NAMESPACE}:${installationId}:${platform}:${arch}:${hostname}`
  const hash = crypto.createHash('sha256').update(rawSeed, 'utf8').digest('hex')
  return `MTDEV_${hash}`
}

function getDeviceMetadata(app, userDataPath) {
  const fingerprint = getDeviceFingerprint(userDataPath)
  const platform = os.platform()
  const osName = platform === 'win32' ? 'Windows' : platform === 'darwin' ? 'macOS' : 'Linux'
  const osVersion = os.release()
  const appVersion = getAppVersion(app)
  const deviceName = os.hostname() || 'Desktop-PC'

  return {
    deviceFingerprint: fingerprint,
    deviceName,
    platform,
    osName,
    osVersion,
    appVersion,
    customerName: 'Trial User',
    companyName: 'Trial Enterprise',
    email: 'trial@muralitraders.com',
    phone: '9999999999',
  }
}

module.exports = {
  getAppVersion,
  getInstallationId,
  getDeviceFingerprint,
  getDeviceMetadata,
  APP_NAMESPACE,
}
