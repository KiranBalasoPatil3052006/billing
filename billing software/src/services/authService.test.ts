import assert from 'node:assert/strict'
import { test } from 'node:test'
import { authService, hashPassword, requirePermission, verifyPassword } from './authService'

const unique = () => `user-${Date.now()}-${Math.random().toString(36).slice(2)}`

test('hashes passwords without storing plaintext and validates credentials', async () => {
  const hash = await hashPassword('correct horse battery')
  assert.notEqual(hash, 'correct horse battery')
  assert.equal(await verifyPassword('correct horse battery', hash), true)
  assert.equal(await verifyPassword('wrong password', hash), false)
})

test('fails closed without session, creates owner/users, and enforces RBAC', async () => {
  authService.logout()
  assert.throws(() => requirePermission('billing.view'), /do not have permission/)
  assert.throws(() => authService.listUsers(), /do not have permission/)

  const ownerName = unique()
  const owner = await authService.createFirstOwner({
    username: ownerName,
    displayName: 'Owner Test',
    email: `${ownerName}@example.com`,
    password: 'correct horse battery',
  })
  assert.equal('password' in owner, false)
  assert.equal('passwordHash' in owner, false)
  assert.equal(owner.role, 'Admin')

  // Unauthenticated callers cannot create users or update owner once bootstrapped
  assert.throws(() => authService.updateUser(owner.id, { role: 'Cashier' }), /do not have permission/)

  await authService.login(ownerName, 'correct horse battery')
  assert.throws(() => authService.updateUser(owner.id, { role: 'Cashier' }), /active Admin/)
  assert.throws(() => authService.updateUser(owner.id, { status: 'inactive' }), /active Admin/)

  const cashierName = unique()
  const user = await authService.createUser({
    username: cashierName,
    displayName: 'Auth Test',
    email: `${cashierName}@example.com`,
    password: 'correct horse battery',
    role: 'Cashier',
  })
  assert.equal(user.role, 'Cashier')
  assert.equal('password' in user, false)

  await assert.rejects(() => authService.login(cashierName, 'wrong password'), /Invalid username/)
  await authService.login(cashierName, 'correct horse battery')
  assert.equal(authService.hasPermission('billing.view'), true)
  assert.equal(authService.hasPermission('inventory.view'), false)
  assert.doesNotThrow(() => requirePermission('billing.view'))
  assert.throws(() => requirePermission('inventory.view'), /do not have permission/)

  // Admin deactivates Cashier; Cashier can no longer log in
  await authService.login(ownerName, 'correct horse battery')
  authService.updateUser(user.id, { status: 'inactive' })
  authService.logout()
  await assert.rejects(() => authService.login(cashierName, 'correct horse battery'), /Invalid username/)
})
