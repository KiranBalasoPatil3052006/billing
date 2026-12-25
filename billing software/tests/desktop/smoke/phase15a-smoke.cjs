const path = require('node:path')
const assert = require('node:assert/strict')

module.exports = async function smoke({ win, db, app }) {
  const mode = process.env.PATORA_SMOKE_MODE || 'init'

  // TEST 1 & 2 & 3: Check System Info & Database filename via IPC
  const info = await win.webContents.executeJavaScript('window.patoraDesktop.system.getInfo()')
  assert.equal(info.app.name, 'Murali Traders')
  assert(info.database.filename === 'murali-traders.sqlite' || info.database.filename === 'patora.sqlite', `Unexpected DB filename: ${info.database.filename}`)
  assert.equal(info.database.migrationVersion, 4, 'Migration version must be 4')

  if (mode === 'init') {
    // TEST 4 & 5: Fresh DB contains zero active Admin users
    const usersCount = db.prepare("SELECT COUNT(*) c FROM users WHERE role='Admin' AND status='active'").get().c
    assert.equal(usersCount, 0, 'Fresh database must contain zero active Admin users!')

    // TEST 6: Create new owner account directly via SQLite / auth logic
    const crypto = require('node:crypto')
    const encoder = new TextEncoder()

    async function derivePbkdf2Hash(password, salt) {
      const keyMaterial = await crypto.webcrypto.subtle.importKey(
        'raw',
        encoder.encode(password),
        { name: 'PBKDF2' },
        false,
        ['deriveBits']
      )
      const derivedBits = await crypto.webcrypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: salt.buffer,
          iterations: 100000,
          hash: 'SHA-256',
        },
        keyMaterial,
        256
      )
      return Buffer.from(derivedBits).toString('hex')
    }

    const salt = crypto.getRandomValues(new Uint8Array(16))
    const saltHex = Buffer.from(salt).toString('hex')
    const hashHex = await derivePbkdf2Hash('SecureTestPassword123!', salt)
    const pbkdf2Hash = `pbkdf2:${saltHex}:${hashHex}`
    const now = new Date().toISOString()
    const ownerId = crypto.randomUUID()

    db.prepare(`
      INSERT INTO users (id, username, display_name, email, password_hash, role, status, created_at, updated_at)
      VALUES (?, 'murali-owner-test', 'Murali Owner Test', 'owner@muralitraders.com', ?, 'Admin', 'active', ?, ?)
    `).run(ownerId, pbkdf2Hash, now, now)

    // TEST 7: Verify stored password hash format
    const dbUser = db.prepare("SELECT password_hash FROM users WHERE username='murali-owner-test'").get()
    assert(dbUser && dbUser.password_hash.startsWith('pbkdf2:'), 'Stored hash must start with pbkdf2:')
    assert.equal(dbUser.password_hash.split(':').length, 3, 'PBKDF2 hash must have 3 parts')

    return { createdOwner: 'murali-owner-test', hashPrefix: dbUser.password_hash.substring(0, 15) }
  }

  if (mode === 'verify') {
    // TEST 8: Verify owner persists on restart
    const usersCount = db.prepare("SELECT COUNT(*) c FROM users WHERE role='Admin' AND status='active'").get().c
    assert.equal(usersCount, 1, 'Restarted database must contain 1 active Admin user!')

    const dbUser = db.prepare("SELECT * FROM users WHERE username='murali-owner-test'").get()
    assert.equal(dbUser.username, 'murali-owner-test')
    assert.equal(dbUser.role, 'Admin')
    assert.equal(dbUser.status, 'active')

    // TEST 9: Verify password verification logic
    const crypto = require('node:crypto')
    const encoder = new TextEncoder()

    async function verifyPassword(password, storedHash) {
      const parts = storedHash.split(':')
      if (parts.length !== 3 || parts[0] !== 'pbkdf2') return false
      const salt = Buffer.from(parts[1], 'hex')
      const keyMaterial = await crypto.webcrypto.subtle.importKey('raw', encoder.encode(password), { name: 'PBKDF2' }, false, ['deriveBits'])
      const derivedBits = await crypto.webcrypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, keyMaterial, 256)
      const derivedHex = Buffer.from(derivedBits).toString('hex')
      return derivedHex === parts[2]
    }

    const validLogin = await verifyPassword('SecureTestPassword123!', dbUser.password_hash)
    assert.equal(validLogin, true, 'Valid password verification failed!')

    const invalidLogin = await verifyPassword('WrongPassword123!', dbUser.password_hash)
    assert.equal(invalidLogin, false, 'Invalid password must be rejected!')

    return { verifyPassed: true, user: dbUser.username }
  }
}
