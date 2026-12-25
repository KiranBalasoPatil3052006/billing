import React, { useState } from 'react'
import {
  activateSoftwareLicense,
  getHeartbeatStatus,
  getLicensingStatus,
  refreshSoftwareLicense,
  type HeartbeatStatus,
  type LicensingStatusSummary,
} from '../../persistence/database'
import {
  card,
  inputStyle,
  primaryBtn,
  secondaryBtn,
  sectionTitle,
  type SettingsTabProps,
} from './settingsStyles'

const RESTRICTED_STATUSES = new Set(['EXPIRED', 'BLOCKED', 'SUSPENDED', 'REVOKED', 'DEACTIVATED', 'DEVICE_BLOCKED', 'USER_SUSPENDED'])

export default function SoftwareLicenseTab({ onAction, onLicenseUpdated }: SettingsTabProps) {
  const [status, setStatus] = useState<LicensingStatusSummary | null>(null)
  const [activationKey, setActivationKey] = useState('')
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'error' | 'warning' | 'info' } | null>(null)
  const [heartbeatStatus, setHeartbeatStatus] = useState<HeartbeatStatus | null>(null)

  const fetchStatus = async () => {
    try {
      const [res, hb] = await Promise.all([getLicensingStatus(), getHeartbeatStatus()])
      if (res) setStatus(res)
      if (hb) setHeartbeatStatus(hb)
    } catch (err) {
      setFeedback({ text: err instanceof Error ? err.message : 'Unable to read license status.', type: 'error' })
    }
  }

  React.useEffect(() => {
    void fetchStatus()
  }, [])

  const formatKeyInput = (val: string) => {
    let cleaned = val.toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (cleaned.startsWith('MT')) cleaned = cleaned.slice(2)
    const parts = []
    for (let i = 0; i < cleaned.length && i < 16; i += 4) parts.push(cleaned.slice(i, i + 4))
    if (cleaned.length === 0) return ''
    return 'MT-' + parts.join('-')
  }

  const handleActivate = async () => {
    const trimmed = activationKey.trim().toUpperCase()
    if (!/^MT-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(trimmed)) {
      setFeedback({ text: 'The activation key format is invalid. Required format: MT-XXXX-XXXX-XXXX-XXXX', type: 'error' })
      return
    }
    setLoading(true)
    setFeedback(null)
    try {
      const res = await activateSoftwareLicense(trimmed)
      if (res.success) {
        setFeedback({ text: res.message || 'Software activated successfully.', type: 'success' })
        if (res.state) setStatus(res.state)
        setActivationKey('')
        onAction(res.message || 'Software activated successfully.', 'success')
        onLicenseUpdated?.()
      } else {
        setFeedback({ text: res.error || 'Activation failed. Please try again.', type: 'error' })
        onAction(res.error || 'Activation failed.', 'error')
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Activation request failed.'
      setFeedback({ text: msg, type: 'error' })
      onAction(msg, 'error')
    } finally {
      setLoading(false)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    setFeedback(null)
    try {
      const res = await refreshSoftwareLicense()
      if (res.state) setStatus(res.state)
      if (res.success) {
        setFeedback({ text: res.message || 'License status updated successfully.', type: 'success' })
        onAction(res.message || 'License status updated successfully.', 'success')
        onLicenseUpdated?.()
      } else if (res.offline) {
        setFeedback({
          text: res.error || 'Unable to contact the licensing server. Cached license state is currently being used.',
          type: 'warning',
        })
        onAction('Cloud licensing server is unreachable. Using cached license state.', 'warning')
        onLicenseUpdated?.()
      } else {
        setFeedback({ text: res.error || 'License status check failed.', type: 'error' })
        onAction(res.error || 'License check failed.', 'error')
        onLicenseUpdated?.()
      }
    } catch (err) {
      setFeedback({ text: err instanceof Error ? err.message : 'Refresh request failed.', type: 'error' })
    } finally {
      setRefreshing(false)
    }
  }

  const upperStatus = (status?.status || '').toUpperCase()
  const isRestricted = RESTRICTED_STATUSES.has(upperStatus)
  const isPaidActive = upperStatus === 'ACTIVE' && status?.mode !== 'TRIAL'
  const isTrial = !isRestricted && !isPaidActive && (status?.mode === 'TRIAL' || upperStatus === 'TRIAL')

  const badgeKey = isPaidActive ? 'ACTIVE' : isTrial ? 'TRIAL' : upperStatus || 'UNINITIALIZED'
  const badgeStyle = (st: string) => {
    switch (st) {
      case 'ACTIVE':
        return { background: '#E8EDF2', color: '#0F2A44', border: '1px solid #CBD5E1' }
      case 'TRIAL':
        return { background: '#EEF4FB', color: '#0F2A44', border: '1px solid #BDD4EE' }
      case 'EXPIRED':
        return { background: '#E8EDF2', color: '#0F2A44', border: '1px solid #CBD5E1' }
      case 'BLOCKED':
      case 'SUSPENDED':
      case 'REVOKED':
      case 'DEACTIVATED':
      case 'DEVICE_BLOCKED':
      case 'USER_SUSPENDED':
        return { background: '#0F2A44', color: '#FFFFFF', border: '1px solid #0F2A44' }
      default:
        return { background: '#F1F5F9', color: '#334155', border: '1px solid #CBD5E1' }
    }
  }

  const expiryDisplay = status?.expiresAt
    ? new Date(status.expiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
    : status?.trialEndsAt
      ? new Date(status.trialEndsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
      : isPaidActive
        ? 'No expiry date set'
        : '—'

  return (
    <div>
      <div style={sectionTitle}>Software License & Activation</div>

      {feedback && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: 8,
            fontSize: 14,
            fontWeight: 500,
            marginBottom: 20,
            background: feedback.type === 'success' ? '#E8EDF2' : feedback.type === 'error' ? '#E8EDF2' : feedback.type === 'warning' ? '#EEF4FB' : '#EEF4FB',
            color: feedback.type === 'success' ? '#0F2A44' : feedback.type === 'error' ? '#0F2A44' : feedback.type === 'warning' ? '#0F2A44' : '#0F2A44',
            border: `1px solid ${feedback.type === 'success' ? '#CBD5E1' : feedback.type === 'error' ? '#CBD5E1' : feedback.type === 'warning' ? '#BDD4EE' : '#BDD4EE'}`,
          }}
        >
          {feedback.text}
        </div>
      )}

      <div style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 13, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>
              Current Status
            </div>
            <div style={{ fontSize: 22, fontWeight: 700, color: '#0F172A', marginTop: 4 }}>
              {isPaidActive ? 'Product License Active' : isTrial ? 'Free Trial Period' : upperStatus || 'UNINITIALIZED'}
            </div>
          </div>
          <span style={{ ...badgeStyle(badgeKey), padding: '6px 16px', borderRadius: 20, fontSize: 13, fontWeight: 700, letterSpacing: '0.05em' }}>
            {isPaidActive ? 'ACTIVE' : isTrial ? 'FREE TRIAL' : upperStatus || 'UNINITIALIZED'}
          </span>
        </div>

        {isTrial && (
          <div style={{ background: '#F6F8FA', border: '1px solid #BDD4EE', borderRadius: 8, padding: 16, marginTop: 12 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#0F2A44', marginBottom: 6 }}>
              Free Trial: {status?.daysRemaining ?? 0} {status?.daysRemaining === 1 ? 'Day Remaining' : 'Days Remaining'}
            </div>
            <div style={{ fontSize: 13, color: '#334155', marginBottom: 8 }}>
              {status?.trialEndsAt
                ? `Your free trial will expire on: ${new Date(status.trialEndsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}`
                : 'Your evaluation trial is currently active.'}
            </div>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#0F2A44' }}>
              Activate your software to continue uninterrupted access.
            </div>
          </div>
        )}
      </div>

      <div style={card}>
        <div style={{ fontSize: 16, fontWeight: 600, color: '#0F172A', marginBottom: 6 }}>
          Software Activation Key
        </div>
        <div style={{ fontSize: 13, color: '#64748B', marginBottom: 16 }}>
          Enter your 16-character Murali Traders product activation key below.
        </div>

        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 280 }}>
            <input
              style={{ ...inputStyle, fontSize: 16, letterSpacing: 2, fontWeight: 600, fontFamily: 'monospace', padding: '10px 14px', textTransform: 'uppercase' }}
              placeholder="MT-XXXX-XXXX-XXXX-XXXX"
              value={activationKey}
              onChange={e => { setActivationKey(formatKeyInput(e.target.value)); setFeedback(null) }}
              maxLength={23}
            />
            <div style={{ fontSize: 11, color: '#64748B', marginTop: 4 }}>
              Format: MT-XXXX-XXXX-XXXX-XXXX (Auto-formatted)
            </div>
          </div>

          <button
            style={{ ...primaryBtn, padding: '11px 24px', fontSize: 14, fontWeight: 600, opacity: loading || !activationKey ? 0.6 : 1, cursor: loading || !activationKey ? 'not-allowed' : 'pointer' }}
            disabled={loading || !activationKey}
            onClick={handleActivate}
          >
            {loading ? 'Activating Software...' : 'Activate Software'}
          </button>
        </div>
      </div>

      <div style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div style={{ fontSize: 16, fontWeight: 600, color: '#0F172A' }}>Subscription & Device Information</div>
          <button style={{ ...secondaryBtn, padding: '7px 16px', fontSize: 13 }} disabled={refreshing} onClick={handleRefresh}>
            {refreshing ? 'Refreshing...' : 'Refresh License Status'}
          </button>
        </div>

        {[
          { label: 'License Key', value: status?.maskedLicenseKey || 'Not Activated' },
          { label: 'Subscription Plan', value: status?.mode ? status.mode.toUpperCase() : '—' },
          { label: 'Status', value: status?.status || 'UNINITIALIZED' },
          { label: 'Activated On', value: status?.activatedAt ? new Date(status.activatedAt).toLocaleString('en-IN') : 'N/A' },
          { label: 'Expires On', value: expiryDisplay },
          { label: 'Activated Device', value: status?.deviceFingerprint ? `This Computer (${status.deviceFingerprint.slice(0, 16)}...)` : 'This Computer' },
          { label: 'Last Cloud Verification', value: status?.lastValidatedAt ? new Date(status.lastValidatedAt).toLocaleString('en-IN') : 'Not yet verified' },
          { label: 'Offline Grace Remaining', value: status?.offlineGraceUntil ? `${status.offlineGraceRemainingDays ?? 0} Days` : 'N/A' },
          { label: 'Cloud Connection Status', value: heartbeatStatus?.cloudReachable ? 'Connected' : heartbeatStatus?.lastSuccessAt ? 'Last reachable: ' + new Date(heartbeatStatus.lastSuccessAt).toLocaleString('en-IN') : 'Unreachable / Offline' },
        ].map(({ label, value }) => (
          <div
            key={label}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingBottom: 10,
              marginBottom: 10,
              borderBottom: '1px solid #F1F5F9',
            }}
          >
            <span style={{ fontSize: 13, color: '#64748B' }}>{label}</span>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#0F172A', fontFamily: label === 'License Key' ? 'monospace' : 'inherit' }}>
              {value}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
