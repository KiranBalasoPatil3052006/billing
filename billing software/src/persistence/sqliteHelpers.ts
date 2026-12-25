import { syncBridge, type SQLiteValue } from './database'

export const sqliteAvailable = () => Boolean(syncBridge())

export const sqlQuery = <T extends Record<string, unknown>>(sql: string, params: SQLiteValue[] = []): T[] => {
  const bridge = syncBridge()
  if (!bridge) return []
  return bridge.query<T>({ sql, params })
}

export const sqlExecute = (sql: string, params: SQLiteValue[] = []): boolean => {
  const bridge = syncBridge()
  if (!bridge) return false
  const result = bridge.execute({ sql, params })
  if (!result) throw new Error('The local database could not save this change.')
  return result
}

let transactionDepth = 0

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return Boolean(value) && (typeof value === 'object' || typeof value === 'function') && typeof (value as PromiseLike<unknown>).then === 'function'
}

export function withSqliteTransaction<T>(operation: () => T): T {
  const bridge = syncBridge()
  if (!bridge) return operation()
  if (!bridge.beginTransaction()) {
    throw new Error('The local database could not start this operation.')
  }
  transactionDepth += 1
  try {
    const result = operation()
    if (isPromiseLike(result)) {
      throw new Error('Asynchronous callbacks are not supported inside withSqliteTransaction.')
    }
    if (!bridge.commitTransaction()) {
      throw new Error('The local database could not commit this operation.')
    }
    return result
  } catch (error) {
    try {
      bridge.rollbackTransaction()
    } catch {}
    throw error instanceof Error ? error : new Error('This operation could not be completed and was rolled back.')
  } finally {
    transactionDepth = Math.max(0, transactionDepth - 1)
  }
}

export const escapeLike = (term: string): string => term.replace(/[\\%_]/g, '\\$&')

export const json = <T>(value: T) => JSON.stringify(value)

export const parseJson = <T>(value: unknown, fallback: T): T => {
  try {
    return typeof value === 'string' ? (JSON.parse(value) as T) : fallback
  } catch {
    return fallback
  }
}
