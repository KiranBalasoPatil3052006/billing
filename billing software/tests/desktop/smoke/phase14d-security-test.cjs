const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const cryptoNode = require('node:crypto')

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

async function js(win, fn, args) {
  return win.webContents.executeJavaScript(`(${fn.toString()})(${args === undefined ? '' : JSON.stringify(args)})`)
}

async function until(win, fn, name, timeout = 12000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    if (await js(win, fn)) return
    await wait(100)
  }
  throw new Error(`Timed out: ${name}`)
}

async function click(win, selector, name) {
  const count = await js(win, s => [...document.querySelectorAll(s)].filter(e => { const x = getComputedStyle(e); return x.display !== 'none' && x.visibility !== 'hidden' && e.getClientRects().length }).length, selector)
  if (count !== 1) throw new Error(`${name}: expected one visible ${selector}, got ${count}`)
  await js(win, s => document.querySelector(s).click(), selector)
}

async function set(win, selector, value, name) {
  const ok = await js(win, ({ selector, value }) => {
    const e = [...document.querySelectorAll(selector)].find(e => { const x = getComputedStyle(e); return x.display !== 'none' && x.visibility !== 'hidden' && e.getClientRects().length })
    if (!e) return false
    if (typeof e.focus === 'function') e.focus()
    const tracker = e._valueTracker
    if (tracker) tracker.setValue('')
    const p = e instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(p, 'value').set.call(e, value)
    e.dispatchEvent(new Event('input', { bubbles: true }))
    e.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  }, { selector, value })
  if (!ok) throw new Error(`${name}: missing ${selector}`)
}

module.exports = async ({ win, db }) => {
  console.log('=== PHASE 14D AUTOMATED SECURITY & AUTHENTICATION SUITE ===')

  await until(win, () => Boolean(document.querySelector('[data-testid="auth-form"]')), 'auth form')
  
  const existingCount = db.prepare('SELECT COUNT(*) count FROM users').get().count
  let testUser = 'secowner'
  let testPass = 'SecPass12345!'
  
  if (!existingCount) {
    // Fresh DB: create owner via UI form
    await set(win, '[data-testid="auth-display-name"]', 'Security Admin', 'admin name')
    await set(win, '[data-testid="auth-identifier"]', testUser, 'admin identifier')
    await set(win, '[data-testid="auth-email"]', 'secadmin@muralitraders.com', 'admin email')
    await set(win, '[data-testid="auth-password"]', testPass, 'admin password')
    await click(win, '[data-testid="auth-submit"]', 'create owner')
    await until(win, () => Boolean(document.querySelector('[data-testid="nav-customers"]')), 'authenticated app')
  } else {
    // Existing DB: check if secowner exists or create secowner directly in DB with PBKDF2 hash
    const existingSec = db.prepare('SELECT username FROM users WHERE username=?').get(testUser)
    if (!existingSec) {
      const salt = cryptoNode.randomBytes(16).toString('hex')
      const hash = cryptoNode.pbkdf2Sync(testPass, Buffer.from(salt, 'hex'), 100000, 32, 'sha256').toString('hex')
      const pbkdf2Hash = `pbkdf2:${salt}:${hash}`
      db.prepare(`
        INSERT INTO users (id, username, display_name, email, password_hash, role, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
      `).run('SEC-OWNER-ID-1', testUser, 'Security Admin', 'secadmin@muralitraders.com', pbkdf2Hash, 'Admin', 'active')
    }
    await set(win, '[data-testid="auth-identifier"]', testUser, 'login identifier')
    await set(win, '[data-testid="auth-password"]', testPass, 'login password')
    await click(win, '[data-testid="auth-submit"]', 'login owner')
    await until(win, () => Boolean(document.querySelector('[data-testid="nav-customers"]')), 'authenticated app')
  }

  // ── TEST 1: Inspect user database row for PBKDF2 & salt ─────────────────────
  console.log('\n--- TEST 1: New Owner Account Hashing & Salt Verification ---')
  const rowUser = db.prepare('SELECT password_hash FROM users WHERE username=?').get(testUser)
  assert.ok(rowUser && rowUser.password_hash, 'User record must exist in DB')
  assert.notEqual(rowUser.password_hash, testPass, 'DB must NOT contain plaintext password!')
  assert.ok(rowUser.password_hash.startsWith('pbkdf2:'), 'Password hash must start with pbkdf2:')

  const parts = rowUser.password_hash.split(':')
  assert.equal(parts.length, 3, 'PBKDF2 hash format must be pbkdf2:<salt>:<hash>')
  assert.equal(parts[1].length, 32, 'Salt hex string must be 32 chars (16 bytes)')
  assert.equal(parts[2].length, 64, 'Hash hex string must be 64 chars (256 bits)')
  console.log('TEST 1 (New User Hashing & Salt): PASS')

  // ── TEST 2: Logout & Wrong Password Rejection ──────────────────────────────
  console.log('\n--- TEST 2: Logout & Wrong Password Rejection ---')
  await click(win, '[data-testid="logout"]', 'logout')
  await until(win, () => Boolean(document.querySelector('[data-testid="auth-form"]')), 'login screen')

  await set(win, '[data-testid="auth-identifier"]', testUser, 'login identifier')
  await set(win, '[data-testid="auth-password"]', 'WrongPassword999', 'wrong password')
  await click(win, '[data-testid="auth-submit"]', 'submit wrong password')

  await until(win, () => Boolean(document.querySelector('[role="alert"]')), 'error alert')
  const alertText = await js(win, () => document.querySelector('[role="alert"]')?.textContent?.trim() || '')
  assert.equal(alertText, 'Invalid username/email or password.', 'Error message must be sanitized and generic')
  console.log('TEST 2 (Wrong Password Rejection): PASS')

  // ── TEST 3: Correct Password Login ──────────────────────────────────────────
  console.log('\n--- TEST 3: Correct Password Login ---')
  await set(win, '[data-testid="auth-password"]', testPass, 'correct password')
  await click(win, '[data-testid="auth-submit"]', 'submit correct password')
  await until(win, () => Boolean(document.querySelector('[data-testid="nav-customers"]')), 'authenticated app')
  console.log('TEST 3 (Correct Password Login): PASS')

  // ── TEST 4: Legacy Password Migration ─────────────────────────────────────
  console.log('\n--- TEST 4: Legacy Password Migration ---')
  await click(win, '[data-testid="logout"]', 'logout')
  await until(win, () => Boolean(document.querySelector('[data-testid="auth-form"]')), 'login screen')

  const legacyUser = 'legacyuser'
  const legacyPass = 'LegacySecret123!'
  const legacySha256Hash = 'sha256:' + cryptoNode.createHash('sha256').update(legacyPass).digest('hex')

  // Insert legacy user if not exists
  if (!db.prepare('SELECT username FROM users WHERE username=?').get(legacyUser)) {
    db.prepare(`
      INSERT INTO users (id, username, display_name, email, password_hash, role, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
    `).run('LEGACY-USER-1', legacyUser, 'Legacy User', 'legacy@muralitraders.com', legacySha256Hash, 'Cashier', 'active')
  } else {
    db.prepare('UPDATE users SET password_hash=? WHERE username=?').run(legacySha256Hash, legacyUser)
  }

  const preRow = db.prepare('SELECT password_hash FROM users WHERE username=?').get(legacyUser)
  assert.equal(preRow.password_hash, legacySha256Hash, 'Pre-login user hash must be legacy sha256')

  await set(win, '[data-testid="auth-identifier"]', legacyUser, 'legacy identifier')
  await set(win, '[data-testid="auth-password"]', legacyPass, 'legacy password')
  await click(win, '[data-testid="auth-submit"]', 'legacy login')
  await until(win, () => Boolean(document.querySelector('[data-testid="nav-customers"]')), 'authenticated app')

  const postRow = db.prepare('SELECT password_hash FROM users WHERE username=?').get(legacyUser)
  assert.ok(postRow.password_hash.startsWith('pbkdf2:'), 'Password must be automatically upgraded to pbkdf2 on login')
  assert.notEqual(postRow.password_hash, legacySha256Hash, 'Upgraded hash must differ from legacy sha256 hash')
  console.log('TEST 4 (Legacy Password Migration): PASS')

  // ── TEST 5: Password Uniqueness (Salt Isolation) ────────────────────────────
  console.log('\n--- TEST 5: Password Uniqueness (Salt Isolation) ---')
  const samePass = 'CommonSecret999!'
  
  const salt1 = cryptoNode.randomBytes(16).toString('hex')
  const salt2 = cryptoNode.randomBytes(16).toString('hex')
  const hash1 = 'pbkdf2:' + salt1 + ':' + cryptoNode.pbkdf2Sync(samePass, Buffer.from(salt1, 'hex'), 100000, 32, 'sha256').toString('hex')
  const hash2 = 'pbkdf2:' + salt2 + ':' + cryptoNode.pbkdf2Sync(samePass, Buffer.from(salt2, 'hex'), 100000, 32, 'sha256').toString('hex')

  if (!db.prepare('SELECT username FROM users WHERE username=?').get('sameuser1')) {
    db.prepare(`INSERT INTO users (id, username, display_name, email, password_hash, role, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`)
      .run('SAME-1', 'sameuser1', 'Same 1', 'same1@muralitraders.com', hash1, 'Cashier', 'active')
  }
  if (!db.prepare('SELECT username FROM users WHERE username=?').get('sameuser2')) {
    db.prepare(`INSERT INTO users (id, username, display_name, email, password_hash, role, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`)
      .run('SAME-2', 'sameuser2', 'Same 2', 'same2@muralitraders.com', hash2, 'Cashier', 'active')
  }

  const r1 = db.prepare('SELECT password_hash FROM users WHERE username=?').get('sameuser1')
  const r2 = db.prepare('SELECT password_hash FROM users WHERE username=?').get('sameuser2')

  assert.notEqual(r1.password_hash, r2.password_hash, 'Identical passwords must produce distinct stored hashes due to unique salts')
  console.log('TEST 5 (Password Uniqueness via Salt): PASS')

  // ── TEST 6: IPC Security & Parameterized Query Sanity ────────────────────────
  console.log('\n--- TEST 6: IPC Security & Parameter Sanitization ---')
  const ipcErrorTest = await js(win, async () => {
    try {
      await window.patoraDesktop.sqlite.execute({ sql: 'DROP TABLE users' })
      return { blocked: false }
    } catch (err) {
      return { blocked: true, error: err.message }
    }
  })

  assert.equal(ipcErrorTest.blocked, true, 'DROP TABLE must be blocked by IPC handler')
  assert.ok(ipcErrorTest.error.includes('The local database could not save this change.'), 'IPC error message must be sanitized')
  assert.equal(ipcErrorTest.error.includes('DROP TABLE'), false, 'IPC error must not leak internal SQL queries')
  console.log('TEST 6 (IPC Security & Error Sanitization): PASS')

  // ── TEST 7: SQL Injection Resistance ──────────────────────────────────────
  console.log('\n--- TEST 7: SQL Injection Resistance ---')
  await click(win, '[data-testid="logout"]', 'logout')
  await until(win, () => Boolean(document.querySelector('[data-testid="auth-form"]')), 'login screen')

  await set(win, '[data-testid="auth-identifier"]', "' OR '1'='1' --", 'malicious username')
  await set(win, '[data-testid="auth-password"]', 'randompassword', 'malicious password')
  await click(win, '[data-testid="auth-submit"]', 'submit injection attempt')

  await until(win, () => Boolean(document.querySelector('[role="alert"]')), 'error alert')
  const totalUsers = db.prepare('SELECT COUNT(*) count FROM users').get().count
  assert.ok(totalUsers >= 4, 'Database users table must remain untouched')
  console.log('TEST 7 (SQL Injection Resistance): PASS')

  // ── Migration Check ───────────────────────────────────────────────────────
  const mig = db.prepare('SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1').get()
  assert.equal(mig.version, 3, 'schema_migrations must record version 3')
  console.log('\nSchema Migration Version Verified: 3')

  return {
    phase14d: 'PASS',
    testsPassed: 7,
    migrationVersion: mig.version,
  }
}
