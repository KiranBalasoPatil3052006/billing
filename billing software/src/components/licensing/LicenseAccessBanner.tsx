import { useState, useEffect } from 'react'
import { getLicenseAccessPolicy, type LicenseAccessPolicy } from '../../persistence/database'
import { IconAlert, IconInfo } from '../ui/Icons'

interface Props {
  refreshKey?: number
  onNavigateToSettings?: () => void
}

export default function LicenseAccessBanner({ refreshKey = 0, onNavigateToSettings }: Props) {
  const [policy, setPolicy] = useState<LicenseAccessPolicy | null>(null)

  useEffect(() => {
    let active = true
    getLicenseAccessPolicy()
      .then(res => {
        if (active) setPolicy(res)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [refreshKey])

  if (!policy || !policy.bannerMessage || policy.accessState === 'ACTIVE') {
    return null
  }

  const isUrgent = policy.bannerType === 'error' || policy.bannerType === 'warning'
  const showManageButton = Boolean(onNavigateToSettings) && (policy.isLimitedAccess || isUrgent)

  return (
    <div
      style={{
        background: isUrgent ? 'var(--primary)' : 'var(--accent-soft)',
        color: isUrgent ? '#FFFFFF' : 'var(--primary)',
        borderBottom: isUrgent ? '1px solid var(--primary)' : '1px solid var(--accent-border)',
        padding: '8px 24px',
        fontSize: 12.5,
        fontWeight: 500,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        flexShrink: 0,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {isUrgent ? <IconAlert size={14} /> : <IconInfo size={14} />}
        <span>{policy.bannerMessage}</span>
      </div>

      {showManageButton && (
        <button
          type="button"
          onClick={onNavigateToSettings}
          className="ui-btn"
          style={{
            height: 28,
            padding: '0 10px',
            fontSize: 12,
            background: isUrgent ? '#FFFFFF' : 'var(--accent)',
            color: isUrgent ? 'var(--primary)' : '#FFFFFF',
            border: 'none',
          }}
        >
          Manage License
        </button>
      )}
    </div>
  )
}
