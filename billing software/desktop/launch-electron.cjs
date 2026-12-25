const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const electronExecutable =
  process.platform === 'win32'
    ? path.join(__dirname, '..', 'node_modules', 'electron', 'dist', 'electron.exe')
    : path.join(__dirname, '..', 'node_modules', 'electron', 'dist', 'electron')

const environment = { ...process.env }
delete environment.ELECTRON_RUN_AS_NODE

const projectRoot = path.join(__dirname, '..')
const requestedArguments = process.argv.slice(2)
const electronSwitches = requestedArguments.filter(argument =>
  ['--no-sandbox', '--disable-gpu', '--in-process-gpu'].includes(argument)
)
const applicationArguments = requestedArguments.filter(argument => !electronSwitches.includes(argument))

const hasSmokeArg = applicationArguments.some(arg => arg.startsWith('--patora-smoke='))
const hasUserDataArg = applicationArguments.some(arg => arg.startsWith('--patora-user-data='))
let autoTempUserData = null

if (hasSmokeArg && !hasUserDataArg) {
  autoTempUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'patora-smoke-'))
  applicationArguments.push(`--patora-user-data=${autoTempUserData}`)
}

const result = spawnSync(electronExecutable, [...electronSwitches, projectRoot, ...applicationArguments], {
  cwd: projectRoot,
  env: environment,
  stdio: 'inherit',
})

if (autoTempUserData) {
  try {
    fs.rmSync(autoTempUserData, { recursive: true, force: true })
  } catch {}
}

if (result.error) {
  console.error(`Unable to launch Electron: ${result.error.stack || result.error}`)
  process.exit(1)
}

process.exit(result.status ?? 1)
