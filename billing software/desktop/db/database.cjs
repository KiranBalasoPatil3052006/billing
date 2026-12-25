const fs = require('node:fs')
const path = require('node:path')
const { migrate } = require('./migrations.cjs')

let db = null
let savepointDepth = 0
const MAX_STATEMENT_CACHE = 200
const statementCache = new Map()

function clearStatementCache() {
  statementCache.clear()
}

function getPreparedStatement(activeDb, sql) {
  let stmt = statementCache.get(sql)
  if (stmt) {
    // Refresh LRU order
    statementCache.delete(sql)
    statementCache.set(sql, stmt)
    return stmt
  }
  stmt = activeDb.prepare(sql)
  if (statementCache.size >= MAX_STATEMENT_CACHE) {
    const oldestKey = statementCache.keys().next().value
    if (oldestKey !== undefined) statementCache.delete(oldestKey)
  }
  statementCache.set(sql, stmt)
  return stmt
}

function resolveDatabaseFile(app) {
  let file = path.join(app.getPath('userData'), 'data', 'murali-traders.sqlite')
  if (!fs.existsSync(file)) {
    const legacyFile = path.join(app.getPath('userData'), 'data', 'patora.sqlite')
    if (fs.existsSync(legacyFile)) {
      file = legacyFile
    }
  }
  return file
}

function requireDb() {
  if (!db) {
    throw new Error('Local database is not open.')
  }
  return db
}

function openDatabase({ app, Database, log }) {
  const file = resolveDatabaseFile(app)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const instance = new Database(file)
  try {
    instance.pragma('journal_mode = WAL')
    instance.pragma('synchronous = NORMAL')
    instance.pragma('busy_timeout = 5000')
    instance.pragma('foreign_keys = ON')
    instance.pragma('temp_store = MEMORY')
    instance.pragma('cache_size = -64000')
    instance.pragma('mmap_size = 268435456')
    const migrationResult = migrate(instance)
    clearStatementCache()
    db = instance
    savepointDepth = 0
    if (typeof log === 'function') {
      log(
        `migration initialization result=success applied=${migrationResult.applied.join(',') || 'none'} current=${migrationResult.current} foreignKeys=${db.pragma('foreign_keys', { simple: true })} journalMode=${db.pragma('journal_mode', { simple: true })}`
      )
      log(`sqlite initialization result=success database=${file}`)
    }
    return db
  } catch (error) {
    try {
      instance.close()
    } catch {}
    db = null
    savepointDepth = 0
    throw error
  }
}

function getDb() {
  return db
}

function closeDatabase() {
  clearStatementCache()
  try {
    if (db) {
      try {
        if (db.inTransaction) db.prepare('ROLLBACK').run()
      } catch {}
      db.close()
    }
  } catch {}
  db = null
  savepointDepth = 0
}

/**
 * Strips single-quoted string literals and double-quoted/backtick identifiers
 * so literal text such as "Pipe -- 20mm", "Drop shipping", or "A; B" does not
 * trigger SQL safety keyword/comment checks.
 */
function stripSqlLiterals(sql) {
  let out = ''
  let i = 0
  while (i < sql.length) {
    const ch = sql[i]
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch
      out += quote === "'" ? "''" : '""'
      i++
      while (i < sql.length) {
        if (sql[i] === quote) {
          if (sql[i + 1] === quote) {
            i += 2
            continue
          }
          i++
          break
        }
        i++
      }
      continue
    }
    // Preserve SQL comment markers outside literals so they get rejected
    out += ch
    i++
  }
  return out
}

function validateParams(rawParams) {
  if (rawParams === undefined) return []
  if (!Array.isArray(rawParams)) {
    throw new Error('Invalid database parameters.')
  }
  const normalized = []
  for (let i = 0; i < rawParams.length; i++) {
    if (!(i in rawParams)) {
      throw new Error('Invalid database parameters.')
    }
    const value = rawParams[i]
    if (value === null) {
      normalized.push(null)
    } else if (typeof value === 'string') {
      normalized.push(value)
    } else if (typeof value === 'number') {
      if (!Number.isFinite(value)) {
        throw new Error('Invalid numeric database parameter.')
      }
      normalized.push(value)
    } else {
      throw new Error('Invalid database parameters.')
    }
  }
  return normalized
}

function validateCommand(command) {
  if (!command || typeof command !== 'object' || typeof command.sql !== 'string') {
    throw new Error('Invalid database command.')
  }
  const sql = command.sql.trim()
  if (!sql || sql.includes('\0')) {
    throw new Error('Invalid database command.')
  }
  const stripped = stripSqlLiterals(sql)
  const strippedLower = stripped.toLowerCase()

  if (/--|\/\*/.test(stripped) || /;/.test(stripped.replace(/;\s*$/, ''))) {
    throw new Error('Invalid database command.')
  }
  if (!/^(select|insert|update|delete|replace|with)\b/.test(strippedLower)) {
    throw new Error('Database operation is not allowed.')
  }
  if (
    /\b(attach|detach|vacuum|pragma|load_extension|create|alter|drop|reindex|begin|commit|rollback|savepoint|release)\b/.test(
      strippedLower
    )
  ) {
    throw new Error('Database operation is not allowed.')
  }
  if (/^(insert|update|delete|replace)\b[\s\S]*\bschema_migrations\b/.test(strippedLower)) {
    throw new Error('Direct modification of schema_migrations is not allowed.')
  }
  if (/^(update|delete|replace)\b[\s\S]*\baudit_logs\b/.test(strippedLower)) {
    throw new Error('Existing audit logs cannot be modified or deleted.')
  }

  return { sql, params: validateParams(command.params) }
}

function run(command) {
  const activeDb = requireDb()
  const safeCommand = validateCommand(command)
  return getPreparedStatement(activeDb, safeCommand.sql).run(...safeCommand.params)
}

function query(command) {
  const activeDb = requireDb()
  const safeCommand = validateCommand(command)
  return getPreparedStatement(activeDb, safeCommand.sql).all(...safeCommand.params)
}

function transaction(commands) {
  const activeDb = requireDb()
  if (!Array.isArray(commands) || commands.length > 500) {
    throw new Error('Invalid database transaction.')
  }
  if (activeDb.inTransaction) {
    throw new Error('Cannot start nested batch transaction while another transaction is active.')
  }
  activeDb.transaction(() => commands.forEach(run))()
}

function beginTransaction() {
  const activeDb = requireDb()
  if (activeDb.inTransaction) {
    savepointDepth = Math.max(1, savepointDepth) + 1
    activeDb.prepare(`SAVEPOINT patora_sp_${savepointDepth}`).run()
  } else {
    activeDb.prepare('BEGIN').run()
    savepointDepth = 1
  }
}

function commitTransaction() {
  const activeDb = requireDb()
  if (!activeDb.inTransaction) {
    savepointDepth = 0
    throw new Error('No active database transaction to commit.')
  }
  if (savepointDepth > 1) {
    const sp = `patora_sp_${savepointDepth}`
    activeDb.prepare(`RELEASE SAVEPOINT ${sp}`).run()
    savepointDepth -= 1
  } else {
    activeDb.prepare('COMMIT').run()
    savepointDepth = 0
  }
}

function rollbackTransaction() {
  const activeDb = requireDb()
  if (!activeDb.inTransaction) {
    savepointDepth = 0
    return
  }
  if (savepointDepth > 1) {
    const sp = `patora_sp_${savepointDepth}`
    try {
      activeDb.prepare(`ROLLBACK TO SAVEPOINT ${sp}`).run()
      activeDb.prepare(`RELEASE SAVEPOINT ${sp}`).run()
    } finally {
      savepointDepth -= 1
    }
  } else {
    try {
      activeDb.prepare('ROLLBACK').run()
    } finally {
      savepointDepth = 0
    }
  }
}

module.exports = {
  resolveDatabaseFile,
  openDatabase,
  getDb,
  requireDb,
  closeDatabase,
  validateCommand,
  stripSqlLiterals,
  run,
  query,
  transaction,
  beginTransaction,
  commitTransaction,
  rollbackTransaction,
}
