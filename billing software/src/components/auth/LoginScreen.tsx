import { useState } from 'react'
import { authService } from '../../services/authService'
import { useAuth } from '../../auth/AuthContext'
import { isValidEmail } from '../../shared/validation'
import { BrandMark } from '../ui/Icons'

interface Props {
  onAction: (message: string, type?: 'success' | 'info' | 'warning' | 'error') => void
}

export default function LoginScreen({ onAction }: Props) {
  const { login, createFirstOwner } = useAuth()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [creating, setCreating] = useState(() => !authService.hasOwner())
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setError('')
    setSubmitting(true)
    try {
      if (creating) {
        const trimmedUser = identifier.trim()
        const trimmedName = displayName.trim()
        const trimmedEmail = email.trim()

        if (!trimmedName) throw new Error('Full Name is required.')
        if (!trimmedUser || trimmedUser.length < 3) throw new Error('Username must be at least 3 characters long.')
        if (!trimmedEmail || !isValidEmail(trimmedEmail)) throw new Error('Please enter a valid email address.')
        if (!password || password.length < 8) throw new Error('Password must be at least 8 characters long.')
        if (password !== confirmPassword) throw new Error('Passwords do not match.')

        await createFirstOwner({
          username: trimmedUser,
          displayName: trimmedName,
          email: trimmedEmail,
          password,
        })
        onAction('Owner account created successfully.', 'success')
      } else {
        await login(identifier.trim(), password)
        onAction('Logged in successfully.', 'success')
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to sign in.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--background)', padding: 24 }}>
      <form
        data-testid="auth-form"
        onSubmit={submit}
        className="ui-card"
        style={{ width: '100%', maxWidth: 400, padding: 32, boxShadow: 'var(--shadow-md)' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24, paddingBottom: 18, borderBottom: '1px solid var(--border)' }}>
          <div style={{ width: 38, height: 38, borderRadius: 8, background: 'var(--primary)', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <BrandMark size={20} />
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--primary)', lineHeight: 1.2 }}>Murali Traders</div>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Pipes & Tubes · Business Management</div>
          </div>
        </div>

        <h1 style={{ fontSize: 20, fontWeight: 700, color: 'var(--foreground)', margin: '0 0 4px', letterSpacing: '-0.01em' }}>
          {creating ? 'Create owner account' : 'Sign in'}
        </h1>
        <p style={{ fontSize: 13, color: 'var(--muted-foreground)', margin: '0 0 20px' }}>
          {creating ? 'Set up the first administrator account to begin.' : 'Enter your credentials to access the workspace.'}
        </p>

        {creating && (
          <div style={{ marginBottom: 14 }}>
            <label htmlFor="auth-display-name" style={labelSt}>Full name</label>
            <input id="auth-display-name" data-testid="auth-display-name" className="ui-input" required value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="e.g. Murali Manager" />
          </div>
        )}

        <div style={{ marginBottom: 14 }}>
          <label htmlFor="auth-identifier" style={labelSt}>
            {creating ? 'Username' : 'Username or email'}
          </label>
          <input id="auth-identifier" data-testid="auth-identifier" className="ui-input" required value={identifier} onChange={e => setIdentifier(e.target.value)} placeholder={creating ? 'e.g. murali-owner' : ''} autoComplete="username" />
        </div>

        {creating && (
          <div style={{ marginBottom: 14 }}>
            <label htmlFor="auth-email" style={labelSt}>Email</label>
            <input id="auth-email" data-testid="auth-email" className="ui-input" required type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="owner@muralitraders.com" autoComplete="email" />
          </div>
        )}

        <div style={{ marginBottom: 14 }}>
          <label htmlFor="auth-password" style={labelSt}>Password</label>
          <input
            id="auth-password"
            data-testid="auth-password"
            className="ui-input"
            required
            minLength={creating ? 8 : undefined}
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            autoComplete={creating ? 'new-password' : 'current-password'}
          />
        </div>

        {creating && (
          <div style={{ marginBottom: 14 }}>
            <label htmlFor="auth-confirm-password" style={labelSt}>Confirm password</label>
            <input id="auth-confirm-password" data-testid="auth-confirm-password" className="ui-input" required minLength={8} type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} autoComplete="new-password" />
          </div>
        )}

        {error && (
          <div role="alert" style={{ color: 'var(--primary)', background: 'var(--primary-soft)', border: '1px solid var(--border-strong)', borderLeft: '3px solid var(--primary)', borderRadius: 6, padding: '10px 12px', fontSize: 12.5, marginTop: 14, fontWeight: 500 }}>
            {error}
          </div>
        )}

        <button
          data-testid="auth-submit"
          type="submit"
          disabled={submitting}
          className="ui-btn ui-btn-primary"
          style={{ width: '100%', height: 38, marginTop: 18, fontSize: 13.5 }}
        >
          {submitting ? 'Please wait...' : creating ? 'Create owner account' : 'Sign in'}
        </button>

        {!creating && !authService.hasOwner() && (
          <button
            type="button"
            className="ui-btn ui-btn-outline"
            onClick={() => setCreating(true)}
            style={{ width: '100%', marginTop: 10 }}
          >
            Create first owner
          </button>
        )}
      </form>
    </div>
  )
}

const labelSt: React.CSSProperties = {
  display: 'block',
  fontSize: 12.5,
  fontWeight: 600,
  color: 'var(--secondary-foreground)',
  marginBottom: 5,
}
