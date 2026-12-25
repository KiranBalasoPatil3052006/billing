import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { authService } from '../services/authService'
import type { ApplicationRole, AuthSession, Permission, RoleName, SessionUser } from '../services/authTypes'

interface AuthContextValue {
  session: AuthSession | null
  login: (identifier: string, password: string) => Promise<void>
  logout: () => void
  createFirstOwner: (input: { username: string; displayName: string; email: string; password: string }) => Promise<void>
  createUser: (input: { username: string; displayName: string; email: string; password: string; role: RoleName }) => Promise<SessionUser>
  hasPermission: (permission: Permission) => boolean
  refresh: () => void
  listUsers: () => SessionUser[]
  listRoles: () => ApplicationRole[]
  updateUser: (id: string, changes: Partial<Pick<SessionUser, 'displayName' | 'email' | 'role' | 'status'>>) => SessionUser
  resetPassword: (id: string, newPassword: string) => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(authService.getSession())
  const refresh = () => setSession(authService.getSession())
  const value = useMemo<AuthContextValue>(() => ({
    session,
    async login(identifier, password) { await authService.login(identifier, password); refresh() },
    logout() { authService.logout(); refresh() },
    async createFirstOwner(input) { await authService.createUser({ ...input, role: 'Admin' }); await authService.login(input.username, input.password); refresh() },
    async createUser(input) { const user = await authService.createUser(input); refresh(); return user },
    hasPermission: permission => authService.hasPermission(permission),
    refresh,
    listUsers: () => authService.listUsers(),
    listRoles: () => authService.listRoles(),
    updateUser: (id, changes) => { const user = authService.updateUser(id, changes); refresh(); return user },
    async resetPassword(id, newPassword) { await authService.resetPassword(id, newPassword); refresh() },
  }), [session])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
