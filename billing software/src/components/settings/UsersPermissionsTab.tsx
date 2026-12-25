import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import type { Permission, RoleName, SessionUser } from '../../services/authTypes'
import { isValidEmail } from '../../shared/validation'
import {
  card,
  fieldWrap,
  inputStyle,
  labelStyle,
  modalBoxStyle,
  modalOverlayStyle,
  primaryBtn,
  secondaryBtn,
  sectionTitle,
  type SettingsTabProps,
} from './settingsStyles'

const ROLES: RoleName[] = ['Admin', 'Accountant', 'Cashier']

const MODULE_GROUPS: Array<{ label: string; perms: Permission[] }> = [
  { label: 'Dashboard', perms: ['dashboard.view'] },
  { label: 'Billing', perms: ['billing.view', 'billing.create', 'billing.receivePayment'] },
  { label: 'Inventory', perms: ['inventory.view', 'inventory.createProduct', 'inventory.adjustStock'] },
  { label: 'Purchases', perms: ['purchases.view', 'purchases.create'] },
  { label: 'Customers', perms: ['customers.view', 'customers.create'] },
  { label: 'Suppliers', perms: ['suppliers.view', 'suppliers.create'] },
  { label: 'Employees', perms: ['employees.view', 'employees.manage'] },
  { label: 'Accounts', perms: ['accounts.view', 'accounts.expense'] },
  { label: 'Reports', perms: ['reports.view'] },
  { label: 'Settings & Users', perms: ['settings.view', 'users.manage'] },
]

type UserModalState =
  | { mode: 'create' }
  | { mode: 'edit'; user: SessionUser }
  | { mode: 'reset'; user: SessionUser }
  | null

export default function UsersPermissionsTab({ onAction }: SettingsTabProps) {
  const { listUsers, listRoles, hasPermission, updateUser, createUser, resetPassword } = useAuth()
  const [refreshTick, setRefreshTick] = useState(0)
  const [modal, setModal] = useState<UserModalState>(null)
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<RoleName>('Cashier')
  const [submitting, setSubmitting] = useState(false)
  const [modalError, setModalError] = useState('')

  const canManageUsers = hasPermission('users.manage')

  const users = useMemo(() => {
    try {
      return listUsers()
    } catch {
      return []
    }
  }, [listUsers, refreshTick])

  const roleList = useMemo(() => listRoles(), [listRoles])

  useEffect(() => {
    if (!modal) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) setModal(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modal, submitting])

  const openCreate = () => {
    setUsername('')
    setDisplayName('')
    setEmail('')
    setPassword('')
    setRole('Cashier')
    setModalError('')
    setModal({ mode: 'create' })
  }

  const openEdit = (u: SessionUser) => {
    setUsername(u.username)
    setDisplayName(u.displayName)
    setEmail(u.email)
    setPassword('')
    setRole(u.role)
    setModalError('')
    setModal({ mode: 'edit', user: u })
  }

  const openReset = (u: SessionUser) => {
    setPassword('')
    setModalError('')
    setModal({ mode: 'reset', user: u })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!modal || submitting) return
    setModalError('')

    if (modal.mode === 'create') {
      if (!username.trim() || !displayName.trim() || !email.trim() || !password) {
        setModalError('All fields are required.')
        return
      }
      if (!isValidEmail(email.trim())) {
        setModalError('Enter a valid email address.')
        return
      }
      if (password.length < 8) {
        setModalError('Password must be at least 8 characters.')
        return
      }
      setSubmitting(true)
      try {
        await createUser({ username: username.trim(), displayName: displayName.trim(), email: email.trim(), password, role })
        onAction('User created successfully.', 'success')
        setRefreshTick(t => t + 1)
        setModal(null)
      } catch (err) {
        setModalError(err instanceof Error ? err.message : 'Unable to create user.')
      } finally {
        setSubmitting(false)
      }
    } else if (modal.mode === 'edit') {
      if (!displayName.trim()) {
        setModalError('Display name is required.')
        return
      }
      if (!isValidEmail(email.trim())) {
        setModalError('Enter a valid email address.')
        return
      }
      setSubmitting(true)
      try {
        updateUser(modal.user.id, {
          displayName: displayName.trim(),
          email: email.trim(),
          role: modal.user.role === 'Admin' ? 'Admin' : role,
        })
        onAction(`Updated ${displayName.trim()}.`, 'success')
        setRefreshTick(t => t + 1)
        setModal(null)
      } catch (err) {
        setModalError(err instanceof Error ? err.message : 'Unable to update user.')
      } finally {
        setSubmitting(false)
      }
    } else if (modal.mode === 'reset') {
      if (password.length < 8) {
        setModalError('New password must be at least 8 characters.')
        return
      }
      setSubmitting(true)
      try {
        await resetPassword(modal.user.id, password)
        onAction(`Password reset for ${modal.user.displayName}.`, 'success')
        setModal(null)
      } catch (err) {
        setModalError(err instanceof Error ? err.message : 'Unable to reset password.')
      } finally {
        setSubmitting(false)
      }
    }
  }

  const roleBadgeColor = (r: string) => {
    if (r === 'Admin') return { background: '#EEF4FB', color: '#1D5FA7' }
    if (r === 'Accountant') return { background: '#E8EDF2', color: '#0F2A44' }
    return { background: '#EEF4FB', color: '#0F2A44' }
  }

  return (
    <div>
      <div style={sectionTitle}>Users & Permissions</div>

      <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '14px 20px',
            borderBottom: '1px solid #E2E8F0',
          }}
        >
          <span style={{ fontWeight: 600, fontSize: 14 }}>Team Members</span>
          <button
            style={{ ...primaryBtn, padding: '7px 14px', fontSize: 13, opacity: canManageUsers ? 1 : 0.5, cursor: canManageUsers ? 'pointer' : 'not-allowed' }}
            disabled={!canManageUsers}
            onClick={openCreate}
          >
            + Add User
          </button>
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#F6F8FA' }}>
              {['User', 'Role', 'Last Login', 'Status', 'Actions'].map(h => (
                <th
                  key={h}
                  style={{
                    textAlign: 'left',
                    padding: '10px 16px',
                    fontSize: 12,
                    fontWeight: 600,
                    color: '#64748B',
                    borderBottom: '1px solid #E2E8F0',
                  }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {users.map((u, i) => (
              <tr key={u.id} style={{ borderBottom: i < users.length - 1 ? '1px solid #F1F5F9' : 'none' }}>
                <td style={{ padding: '12px 16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: '50%',
                        background: '#0F2A44',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 12,
                        fontWeight: 600,
                        flexShrink: 0,
                      }}
                    >
                      {u.displayName.split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 500, color: '#0F172A' }}>{u.displayName}</div>
                      <div style={{ fontSize: 11.5, color: '#64748B' }}>{u.username} · {u.email}</div>
                    </div>
                  </div>
                </td>
                <td style={{ padding: '12px 16px' }}>
                  <span style={{ ...roleBadgeColor(u.role), padding: '3px 10px', borderRadius: 12, fontSize: 12, fontWeight: 500 }}>
                    {u.role}
                  </span>
                </td>
                <td style={{ padding: '12px 16px', fontSize: 13, color: '#64748B' }}>
                  {u.lastLogin ? new Date(u.lastLogin).toLocaleString('en-IN') : 'Never'}
                </td>
                <td style={{ padding: '12px 16px' }}>
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 500,
                      color: u.status === 'active' ? '#0F2A44' : '#64748B',
                      background: u.status === 'active' ? '#E8EDF2' : '#F1F5F9',
                      padding: '3px 10px',
                      borderRadius: 12,
                    }}
                  >
                    {u.status === 'active' ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td style={{ padding: '12px 16px' }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      style={{ ...secondaryBtn, padding: '5px 10px', fontSize: 12, opacity: canManageUsers ? 1 : 0.5 }}
                      disabled={!canManageUsers}
                      onClick={() => openEdit(u)}
                    >
                      Edit
                    </button>
                    <button
                      style={{ ...secondaryBtn, padding: '5px 10px', fontSize: 12, opacity: canManageUsers ? 1 : 0.5 }}
                      disabled={!canManageUsers}
                      onClick={() => openReset(u)}
                    >
                      Reset Password
                    </button>
                    <button
                      style={{
                        ...secondaryBtn,
                        padding: '5px 10px',
                        fontSize: 12,
                        color: u.status === 'active' ? '#0F2A44' : '#1D5FA7',
                        borderColor: u.status === 'active' ? '#0F2A44' : '#1D5FA7',
                        opacity: !canManageUsers || u.role === 'Admin' ? 0.45 : 1,
                        cursor: !canManageUsers || u.role === 'Admin' ? 'not-allowed' : 'pointer',
                      }}
                      disabled={!canManageUsers || u.role === 'Admin'}
                      onClick={() => {
                        try {
                          const nextStatus = u.status === 'active' ? 'inactive' : 'active'
                          updateUser(u.id, { status: nextStatus })
                          setRefreshTick(t => t + 1)
                          onAction(`${u.displayName} marked ${nextStatus}.`, 'success')
                        } catch (error) {
                          onAction(error instanceof Error ? error.message : 'Unable to update user.', 'error')
                        }
                      }}
                    >
                      {u.status === 'active' ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '14px 20px', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>Role Permission Matrix</span>
          <span style={{ fontSize: 12, color: '#64748B' }}>Enforced automatically by assigned role</span>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#F6F8FA' }}>
                <th style={{ textAlign: 'left', padding: '10px 16px', fontSize: 12, fontWeight: 600, color: '#64748B', borderBottom: '1px solid #E2E8F0', minWidth: 160 }}>
                  Module
                </th>
                {ROLES.map(r => (
                  <th key={r} style={{ textAlign: 'center', padding: '10px 16px', fontSize: 12, fontWeight: 600, color: '#64748B', borderBottom: '1px solid #E2E8F0' }}>
                    {r}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MODULE_GROUPS.map((group, i) => (
                <tr key={group.label} style={{ borderBottom: i < MODULE_GROUPS.length - 1 ? '1px solid #F1F5F9' : 'none' }}>
                  <td style={{ padding: '10px 16px', fontSize: 13, color: '#334155', fontWeight: 500 }}>{group.label}</td>
                  {ROLES.map(r => {
                    const roleDef = roleList.find(rl => rl.name === r)
                    const granted = roleDef ? group.perms.filter(p => roleDef.permissions.includes(p)).length : 0
                    const label = granted === 0 ? '—' : granted === group.perms.length ? 'Full' : 'View'
                    return (
                      <td key={r} style={{ padding: '10px 16px', textAlign: 'center', fontSize: 12, fontWeight: 600, color: granted === 0 ? '#64748B' : granted === group.perms.length ? '#0F2A44' : '#1D5FA7' }}>
                        {label}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modal && (
        <div style={modalOverlayStyle} onClick={() => { if (!submitting) setModal(null) }}>
          <form
            role="dialog"
            aria-modal="true"
            aria-label={modal.mode === 'create' ? 'Add User' : modal.mode === 'edit' ? 'Edit User' : 'Reset Password'}
            style={modalBoxStyle}
            onClick={e => e.stopPropagation()}
            onSubmit={handleSubmit}
          >
            <div style={{ fontSize: 17, fontWeight: 700, color: '#0F172A', marginBottom: 14 }}>
              {modal.mode === 'create' ? 'Add Team Member' : modal.mode === 'edit' ? `Edit ${modal.user.displayName}` : `Reset Password — ${modal.user.displayName}`}
            </div>

            {modalError && (
              <div style={{ marginBottom: 14, padding: '10px 12px', borderRadius: 6, background: '#F1F5F9', border: '1px solid #CBD5E1', color: '#0F2A44', fontSize: 13 }}>
                {modalError}
              </div>
            )}

            {modal.mode === 'create' && (
              <div style={fieldWrap}>
                <label htmlFor="usr-username" style={labelStyle}>Username *</label>
                <input id="usr-username" style={inputStyle} value={username} onChange={e => setUsername(e.target.value)} autoFocus />
              </div>
            )}

            {(modal.mode === 'create' || modal.mode === 'edit') && (
              <>
                <div style={fieldWrap}>
                  <label htmlFor="usr-display" style={labelStyle}>Display Name *</label>
                  <input id="usr-display" style={inputStyle} value={displayName} onChange={e => setDisplayName(e.target.value)} />
                </div>
                <div style={fieldWrap}>
                  <label htmlFor="usr-email" style={labelStyle}>Email *</label>
                  <input id="usr-email" type="email" style={inputStyle} value={email} onChange={e => setEmail(e.target.value)} />
                </div>
                <div style={fieldWrap}>
                  <label htmlFor="usr-role" style={labelStyle}>Role</label>
                  <select
                    id="usr-role"
                    style={inputStyle}
                    value={role}
                    disabled={modal.mode === 'edit' && modal.user.role === 'Admin'}
                    onChange={e => setRole(e.target.value as RoleName)}
                  >
                    {(modal.mode === 'edit' && modal.user.role === 'Admin' ? ['Admin'] : ['Accountant', 'Cashier']).map(r => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {(modal.mode === 'create' || modal.mode === 'reset') && (
              <div style={fieldWrap}>
                <label htmlFor="usr-password" style={labelStyle}>{modal.mode === 'reset' ? 'New Password (8+ characters) *' : 'Password (8+ characters) *'}</label>
                <input id="usr-password" type="password" style={inputStyle} value={password} onChange={e => setPassword(e.target.value)} minLength={8} />
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
              <button type="button" style={secondaryBtn} disabled={submitting} onClick={() => setModal(null)}>
                Cancel
              </button>
              <button type="submit" style={primaryBtn} disabled={submitting}>
                {submitting ? 'Saving…' : modal.mode === 'create' ? 'Create User' : modal.mode === 'edit' ? 'Save Changes' : 'Reset Password'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
