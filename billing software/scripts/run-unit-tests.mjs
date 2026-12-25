import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')

function collectTestFiles(dir) {
  const results = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...collectTestFiles(full))
    } else if (entry.name.endsWith('.test.ts')) {
      results.push(path.relative(root, full))
    }
  }
  return results.sort()
}

const testFiles = collectTestFiles(path.join(root, 'src'))
if (testFiles.length === 0) {
  console.error('No unit test files found under src/.')
  process.exit(1)
}

const tsxCli = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs')
const result = spawnSync(process.execPath, [tsxCli, '--test', ...testFiles], {
  cwd: root,
  stdio: 'inherit',
})

if (result.error) {
  console.error(result.error)
  process.exit(1)
}

process.exit(result.status ?? 1)
