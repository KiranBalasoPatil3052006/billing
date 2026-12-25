import type { ApplicationRole, ApplicationUser, Permission, RoleName } from './authTypes'
import { sqliteAvailable, sqlExecute, sqlQuery } from '../persistence/sqliteHelpers'

const now = () => new Date().toISOString()

export const ALL_PERMISSIONS: Permission[] = [
  'dashboard.view', 'billing.view', 'billing.create', 'billing.edit', 'billing.cancel', 'billing.receivePayment',
  'inventory.view', 'inventory.createProduct', 'inventory.editProduct', 'inventory.adjustStock',
  'purchases.view', 'purchases.create', 'purchases.edit', 'purchases.cancel',
  'customers.view', 'customers.create', 'customers.edit', 'suppliers.view', 'suppliers.create', 'suppliers.edit',
  'employees.view', 'employees.manage',
  'accounts.view', 'accounts.customerPayment', 'accounts.supplierPayment', 'accounts.expense', 'reports.view',
  'settings.view', 'users.manage', 'roles.manage', 'permissions.manage',
]

const rolePermissions: Record<RoleName, Permission[]> = {
  Admin: ALL_PERMISSIONS,
  Accountant: [
    'dashboard.view', 'billing.view', 'billing.create', 'billing.edit', 'billing.receivePayment',
    'purchases.view', 'purchases.create', 'purchases.edit', 'customers.view', 'customers.create', 'customers.edit',
    'suppliers.view', 'suppliers.create', 'suppliers.edit', 'employees.view',
    'accounts.view', 'accounts.customerPayment', 'accounts.supplierPayment', 'accounts.expense', 'reports.view',
  ],
  Cashier: ['dashboard.view', 'billing.view', 'billing.create', 'billing.receivePayment', 'customers.view'],
}

export const roles: ApplicationRole[] = (Object.keys(rolePermissions) as RoleName[]).map(name => ({
  name,
  permissions: [...rolePermissions[name]],
}))

const users = new Map<string, ApplicationUser>()

const fromRow = (row: Record<string, unknown>): ApplicationUser => ({
  id: String(row.id),
  username: String(row.username),
  displayName: String(row.display_name),
  email: String(row.email),
  passwordHash: String(row.password_hash),
  role: String(row.role) as RoleName,
  status: String(row.status) as ApplicationUser['status'],
  createdAt: String(row.created_at),
  updatedAt: String(row.updated_at),
  lastLogin: row.last_login ? String(row.last_login) : undefined,
})

export const authRepository = {
  listUsers(): ApplicationUser[] {
    if (sqliteAvailable()) {
      return sqlQuery<Record<string, unknown>>('SELECT * FROM users ORDER BY created_at').map(fromRow)
    }
    return [...users.values()].map(user => ({ ...user }))
  },
  findByIdentifier(identifier: string): ApplicationUser | undefined {
    const value = identifier.trim().toLowerCase()
    if (!value) return undefined
    if (sqliteAvailable()) {
      const row = sqlQuery<Record<string, unknown>>(
        'SELECT * FROM users WHERE lower(username) = ? OR lower(email) = ? LIMIT 1',
        [value, value]
      )[0]
      return row ? fromRow(row) : undefined
    }
    return [...users.values()].find(user => user.username.toLowerCase() === value || user.email.toLowerCase() === value)
  },
  findById(id: string): ApplicationUser | undefined {
    if (sqliteAvailable()) {
      const row = sqlQuery<Record<string, unknown>>('SELECT * FROM users WHERE id = ? LIMIT 1', [id])[0]
      return row ? fromRow(row) : undefined
    }
    const user = users.get(id)
    return user ? { ...user } : undefined
  },
  create(input: Omit<ApplicationUser, 'id' | 'createdAt' | 'updatedAt'>): ApplicationUser {
    const user: ApplicationUser = {
      id: crypto.randomUUID(),
      username: input.username.trim(),
      displayName: input.displayName.trim(),
      email: input.email.trim().toLowerCase(),
      passwordHash: input.passwordHash,
      role: input.role,
      status: input.status,
      createdAt: now(),
      updatedAt: now(),
      lastLogin: input.lastLogin,
    }
    if (sqliteAvailable()) {
      sqlExecute(
        'INSERT INTO users (id, username, display_name, email, password_hash, role, status, created_at, updated_at, last_login) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          user.id,
          user.username,
          user.displayName,
          user.email,
          user.passwordHash,
          user.role,
          user.status,
          user.createdAt,
          user.updatedAt,
          user.lastLogin ?? null,
        ]
      )
    } else {
      users.set(user.id, user)
    }
    return { ...user }
  },
  update(id: string, changes: Partial<ApplicationUser>): ApplicationUser {
    const current = authRepository.findById(id)
    if (!current) throw new Error('User was not found.')
    const updated: ApplicationUser = {
      id,
      username: changes.username !== undefined ? changes.username.trim() : current.username,
      displayName: changes.displayName !== undefined ? changes.displayName.trim() : current.displayName,
      email: changes.email !== undefined ? changes.email.trim().toLowerCase() : current.email,
      passwordHash: changes.passwordHash !== undefined ? changes.passwordHash : current.passwordHash,
      role: changes.role !== undefined ? changes.role : current.role,
      status: changes.status !== undefined ? changes.status : current.status,
      createdAt: current.createdAt,
      updatedAt: now(),
      lastLogin: changes.lastLogin !== undefined ? changes.lastLogin : current.lastLogin,
    }
    if (sqliteAvailable()) {
      sqlExecute(
        'UPDATE users SET username = ?, display_name = ?, email = ?, password_hash = ?, role = ?, status = ?, updated_at = ?, last_login = ? WHERE id = ?',
        [
          updated.username,
          updated.displayName,
          updated.email,
          updated.passwordHash,
          updated.role,
          updated.status,
          updated.updatedAt,
          updated.lastLogin ?? null,
          id,
        ]
      )
    } else {
      users.set(id, updated)
    }
    return { ...updated }
  },
  getRolePermissions(role: RoleName): Permission[] {
    return [...(roles.find(item => item.name === role)?.permissions ?? [])]
  },
  hasOwner(): boolean {
    if (sqliteAvailable()) {
      return sqlQuery("SELECT 1 AS ok FROM users WHERE role = 'Admin' AND status = 'active' LIMIT 1").length > 0
    }
    return [...users.values()].some(user => user.role === 'Admin' && user.status === 'active')
  },
}
