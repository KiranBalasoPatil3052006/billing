import React, { useEffect } from 'react'
import {
  exportBusinessData,
  refreshSoftwareLicense,
  type LicenseAccessPolicy,
} from '../../persistence/database'
import { IconCheck, IconLock } from '../ui/Icons'

interface Props {
  policy: LicenseAccessPolicy | null
  onClose: () => void
  onNavigateToSettings: () => void
  onLicenseUpdated?: () => void
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
}

export default function LimitedAccessModal({
  policy,
  onClose,
  onNavigateToSettings,
  onLicenseUpdated,
  onAction,
}: Props) {
  const [refreshing, setRefreshing] = React.useState(false)
  const [exporting, setExporting] = React.useState(false)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      const res = await refreshSoftwareLicense()
      onLicenseUpdated?.()
      if (res.success) {
        onAction(res.message || 'License status updated successfully.', 'success')
        onClose()
      } else {
        onAction(res.error || 'License refresh failed.', 'warning')
      }
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Unable to refresh license.', 'error')
    } finally {
      setRefreshing(false)
    }
  }

  const handleExport = async () => {
    setExporting(true)
    try {
      const res = await exportBusinessData()
      if (!res.canceled && res.path) {
        onAction('Business data exported successfully.', 'success')
      }
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Business data export failed.', 'error')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div style={overlayStyle} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div role="dialog" aria-modal="true" aria-labelledby="limited-access-title" className="ui-card" style={boxStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <div style={{ width: 40, height: 40, borderRadius: 8, background: 'var(--primary-soft)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <IconLock size={20} />
          </div>
          <div>
            <div id="limited-access-title" style={{ fontSize: 17, fontWeight: 700, color: 'var(--primary)' }}>
              Limited Access Mode
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {policy?.accessState || 'RESTRICTED'}
            </div>
          </div>
        </div>

        <p style={{ fontSize: 13.5, color: 'var(--secondary-foreground)', lineHeight: 1.55, margin: '0 0 16px' }}>
          {policy?.restrictionReason || 'Your software license requires verification before creating new business transactions.'}
        </p>

        <div style={{ background: 'var(--accent-soft)', border: '1px solid var(--accent-border)', padding: 14, borderRadius: 8, marginBottom: 20 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--primary)', marginBottom: 8 }}>
            Your business data remains safe & accessible:
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 12.5, color: 'var(--secondary-foreground)', fontWeight: 500 }}>
            {['View existing records', 'Export data (.mtdata)', 'Create database backups', 'Manage license settings'].map(item => (
              <div key={item} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <IconCheck size={13} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button type="button" className="ui-btn ui-btn-primary" disabled={refreshing} onClick={handleRefresh}>
            {refreshing ? 'Refreshing License...' : 'Refresh License Status'}
          </button>
          <button
            type="button"
            className="ui-btn ui-btn-navy"
            onClick={() => {
              onClose()
              onNavigateToSettings()
            }}
          >
            Go to License Settings
          </button>
          <button type="button" className="ui-btn ui-btn-outline" disabled={exporting} onClick={handleExport}>
            {exporting ? 'Exporting Data...' : 'Export Business Data (.mtdata)'}
          </button>
          <button type="button" className="ui-btn ui-btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

const overlayStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(15, 23, 42, 0.5)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 2000,
  padding: 16,
  animation: 'fadeIn 0.14s ease',
}

const boxStyle: React.CSSProperties = {
  padding: 24,
  width: '100%',
  maxWidth: 460,
  boxShadow: 'var(--shadow-lg)',
}
