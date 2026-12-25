import { authRepository, roles } from './authRepository'
import type { ApplicationUser, AuthSession, Permission, RoleName, SessionUser } from './authTypes'
import { isValidEmail } from '../shared/validation'

const encoder = new TextEncoder()
const toHex = (bytes: Uint8Array) => [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('')

function fromHex(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < hex.length; i += 2) {
    out[i / 2] = Number.parseInt(hex.slice(i, i + 2), 16)
  }
  return out
}

function constantTimeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

function ensureCryptoSubtle(): SubtleCrypto {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Secure cryptography is unavailable in this environment.')
  }
  return globalThis.crypto.subtle
}

async function derivePbkdf2Hash(password: string, salt: Uint8Array): Promise<string> {
  const subtle = ensureCryptoSubtle()
  const keyMaterial = await subtle.importKey('raw', encoder.encode(password), { name: 'PBKDF2' }, false, ['deriveBits'])
  const saltCopy = new Uint8Array(salt)
  const derivedBits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltCopy,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  )
  return toHex(new Uint8Array(derivedBits))
}

export async function hashPassword(password: string): Promise<string> {
  if (!password || password.length < 8) throw new Error('Password must contain at least 8 characters.')
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16))
  const hashHex = await derivePbkdf2Hash(password, salt)
  return `pbkdf2:${toHex(salt)}:${hashHex}`
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  if (!passwordHash || !password) return false

  if (passwordHash.startsWith('pbkdf2:')) {
    const parts = passwordHash.split(':')
    if (parts.length !== 3) return false
    const salt = fromHex(parts[1])
    if (!salt || salt.length === 0) return false
    const expectedHashHex = parts[2]
    const derivedHashHex = await derivePbkdf2Hash(password, salt)
    return constantTimeCompare(derivedHashHex, expectedHashHex)
  }

  if (passwordHash.startsWith('sha256:')) {
    const subtle = ensureCryptoSubtle()
    const digest = await subtle.digest('SHA-256', encoder.encode(password))
    const legacyHash = `sha256:${toHex(new Uint8Array(digest))}`
    return constantTimeCompare(legacyHash, passwordHash)
  }

  return false
}

const publicUser = (user: ApplicationUser): SessionUser => {
  const { passwordHash: _passwordHash, ...safeUser } = user
  return safeUser
}

let currentSession: AuthSession | null = null

export const authService = {
  getSession(): AuthSession | null {
    return currentSession
      ? { ...currentSession, user: { ...currentSession.user }, permissions: [...currentSession.permissions] }
      : null
  },
  getCurrentUser(): SessionUser | null {
    return currentSession ? { ...currentSession.user } : null
  },
  async createUser(input: {
    username: string
    displayName: string
    email: string
    password: string
    role: RoleName
  }): Promise<SessionUser> {
    const username = input.username.trim()
    const displayName = input.displayName.trim()
    const email = input.email.trim().toLowerCase()

    if (!username) throw new Error('Username is required.')
    if (!displayName) throw new Error('Display name is required.')
    if (!email || !isValidEmail(email)) throw new Error('Enter a valid email address.')
    if (!['Admin', 'Accountant', 'Cashier'].includes(input.role)) throw new Error('Invalid user role.')

    const hasExistingOwner = authRepository.hasOwner()
    const isInitialBootstrap = !hasExistingOwner && input.role === 'Admin'
    if (!isInitialBootstrap) {
      this.assertPermission('users.manage')
    }

    if (authRepository.findByIdentifier(username) || authRepository.findByIdentifier(email)) {
      throw new Error('Username or email is already in use.')
    }
    if (input.role === 'Admin' && hasExistingOwner) {
      throw new Error('An active Admin already exists.')
    }

    const passwordHash = await hashPassword(input.password)
    const user = authRepository.create({
      username,
      displayName,
      email,
      passwordHash,
      role: input.role,
      status: 'active',
    })
    return publicUser(user)
  },
  async createFirstOwner(input: {
    username: string
    displayName: string
    email: string
    password: string
  }): Promise<SessionUser> {
    if (authRepository.hasOwner()) {
      throw new Error('An active Admin already exists.')
    }
    return this.createUser({ ...input, role: 'Admin' })
  },
  async login(identifier: string, password: string): Promise<AuthSession> {
    const trimmed = identifier.trim()
    if (!trimmed || !password) throw new Error('Invalid username/email or password.')
    const user = authRepository.findByIdentifier(trimmed)
    if (!user || user.status !== 'active' || !(await verifyPassword(password, user.passwordHash))) {
      throw new Error('Invalid username/email or password.')
    }

    let activePasswordHash = user.passwordHash
    if (user.passwordHash.startsWith('sha256:')) {
      activePasswordHash = await hashPassword(password)
      authRepository.update(user.id, { passwordHash: activePasswordHash })
    }

    const updated = authRepository.update(user.id, { lastLogin: new Date().toISOString() })
    currentSession = {
      user: publicUser(updated),
      permissions: authRepository.getRolePermissions(updated.role),
      authenticatedAt: new Date().toISOString(),
    }
    return this.getSession()!
  },
  logout() {
    currentSession = null
  },
  hasPermission(permission: Permission): boolean {
    return currentSession?.permissions.includes(permission) ?? false
  },
  assertPermission(permission: Permission) {
    if (!currentSession || !this.hasPermission(permission)) {
      throw new Error('You do not have permission to perform this action.')
    }
  },
  listUsers(): SessionUser[] {
    if (!currentSession || (!this.hasPermission('users.manage') && !this.hasPermission('settings.view'))) {
      throw new Error('You do not have permission to view users.')
    }
    return authRepository.listUsers().map(publicUser)
  },
  hasOwner() {
    return authRepository.hasOwner()
  },
  updateUser(
    id: string,
    changes: Partial<Pick<ApplicationUser, 'displayName' | 'email' | 'role' | 'status'>>
  ): SessionUser {
    this.assertPermission('users.manage')
    const target = authRepository.findById(id)
    if (!target) throw new Error('User was not found.')

    if (changes.email !== undefined) {
      const nextEmail = changes.email.trim().toLowerCase()
      if (!isValidEmail(nextEmail)) throw new Error('Enter a valid email address.')
      const existing = authRepository.findByIdentifier(nextEmail)
      if (existing && existing.id !== id) {
        throw new Error('Email is already in use by another user.')
      }
    }
    if (changes.displayName !== undefined && !changes.displayName.trim()) {
      throw new Error('Display name is required.')
    }
    if (changes.role !== undefined && !['Admin', 'Accountant', 'Cashier'].includes(changes.role)) {
      throw new Error('Invalid user role.')
    }
    if (
      target.role === 'Admin' &&
      ((changes.role && changes.role !== 'Admin') || changes.status === 'inactive')
    ) {
      throw new Error('The active Admin cannot be demoted or deactivated.')
    }
    if (changes.role === 'Admin' && target.role !== 'Admin' && authRepository.hasOwner()) {
      throw new Error('An active Admin already exists.')
    }

    const sanitized: Partial<Pick<ApplicationUser, 'displayName' | 'email' | 'role' | 'status'>> = {}
    if (changes.displayName !== undefined) sanitized.displayName = changes.displayName.trim()
    if (changes.email !== undefined) sanitized.email = changes.email.trim().toLowerCase()
    if (changes.role !== undefined) sanitized.role = changes.role
    if (changes.status !== undefined) sanitized.status = changes.status

    const updated = authRepository.update(id, sanitized)
    if (currentSession?.user.id === id) {
      currentSession = {
        ...currentSession,
        user: publicUser(updated),
        permissions: authRepository.getRolePermissions(updated.role),
      }
    }
    return publicUser(updated)
  },
  async resetPassword(id: string, newPassword: string): Promise<void> {
    this.assertPermission('users.manage')
    const target = authRepository.findById(id)
    if (!target) throw new Error('User was not found.')
    const passwordHash = await hashPassword(newPassword)
    authRepository.update(id, { passwordHash })
  },
  listRoles() {
    return roles.map(role => ({ ...role, permissions: [...role.permissions] }))
  },
}

export function requirePermission(permission: Permission) {
  authService.assertPermission(permission)
}
