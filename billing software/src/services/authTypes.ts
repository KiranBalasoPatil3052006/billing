export type UserStatus = 'active' | 'inactive'

export type RoleName = 'Admin' | 'Accountant' | 'Cashier'

export type Permission =
  | 'dashboard.view'
  | 'billing.view' | 'billing.create' | 'billing.edit' | 'billing.cancel' | 'billing.receivePayment'
  | 'inventory.view' | 'inventory.createProduct' | 'inventory.editProduct' | 'inventory.adjustStock'
  | 'purchases.view' | 'purchases.create' | 'purchases.edit' | 'purchases.cancel'
  | 'customers.view' | 'customers.create' | 'customers.edit'
  | 'suppliers.view' | 'suppliers.create' | 'suppliers.edit'
  | 'employees.view' | 'employees.manage'
  | 'accounts.view' | 'accounts.customerPayment' | 'accounts.supplierPayment' | 'accounts.expense'
  | 'reports.view' | 'settings.view' | 'users.manage' | 'roles.manage' | 'permissions.manage'

export interface ApplicationRole {
  name: RoleName
  permissions: Permission[]
}

export interface ApplicationUser {
  id: string
  username: string
  displayName: string
  email: string
  passwordHash: string
  role: RoleName
  status: UserStatus
  createdAt: string
  updatedAt: string
  lastLogin?: string
}

export type SessionUser = Omit<ApplicationUser, 'passwordHash'>

export interface AuthSession {
  user: SessionUser
  permissions: Permission[]
  authenticatedAt: string
}
