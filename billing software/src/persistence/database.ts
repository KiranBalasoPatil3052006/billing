import { migrations, type Migration } from './migrations'
import type { DatabaseRuntime, SQLiteBridge, SQLiteSyncBridge } from './types'

const bridge = (): SQLiteBridge | undefined => {
  if (typeof window === 'undefined') return undefined
  return window.patoraDesktop?.sqlite
}

export const syncBridge = (): SQLiteSyncBridge | undefined => {
  if (typeof window === 'undefined') return undefined
  return window.patoraDesktop?.sqliteSync
}

export function getDatabaseRuntime(): DatabaseRuntime {
  return bridge() ? 'desktop-sqlite' : 'browser'
}

export class DatabaseUnavailableError extends Error {
  constructor() {
    super('Local SQLite is available only through the Windows desktop database bridge.')
    this.name = 'DatabaseUnavailableError'
  }
}

function missingBridge(): SQLiteBridge {
  throw new DatabaseUnavailableError()
}

export async function initializeDatabase(database: SQLiteBridge = bridge() ?? missingBridge()): Promise<void> {
  const rows = await database
    .query<{ version: number }>({
      sql: 'SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1',
    })
    .catch(async () => {
      await database.execute({
        sql: 'CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)',
      })
      return []
    })
  const currentVersion = rows[0]?.version ?? 0
  const pending = migrations.filter((migration: Migration) => migration.version > currentVersion)
  for (const migration of pending) {
    await database.transaction([
      ...migration.statements.map(sql => ({ sql })),
      {
        sql: 'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
        params: [migration.version, migration.name, new Date().toISOString()],
      },
    ])
  }
}

export * from './types'
export * from './clients/exportClient'
export * from './clients/portabilityClient'
export * from './clients/licensingClient'
export * from './clients/systemClient'
