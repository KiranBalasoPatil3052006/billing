import type { ReactNode } from 'react'
import { IconArrowDown, IconTrendUp } from './ui/Icons'

interface Props {
  label: string
  value: string
  sub?: string
  trend?: number
  emphasis?: 'primary' | 'accent' | 'neutral'
  color?: string
  icon?: ReactNode
  onClick?: () => void
}

export default function KPICard({ label, value, sub, trend, emphasis = 'neutral', icon, onClick }: Props) {
  const trendPositive = trend !== undefined && trend >= 0
  const barColor =
    emphasis === 'primary' ? 'var(--primary)' : emphasis === 'accent' ? 'var(--accent)' : 'var(--border-strong)'
  const iconColor =
    emphasis === 'primary' ? 'var(--primary)' : emphasis === 'accent' ? 'var(--accent)' : 'var(--secondary-foreground)'
  const iconBg =
    emphasis === 'primary' ? 'var(--primary-soft)' : emphasis === 'accent' ? 'var(--accent-soft)' : 'var(--surface-subtle)'

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      className={onClick ? 'ui-card-interactive' : 'ui-card'}
      onClick={onClick}
      onKeyDown={e => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          onClick()
        }
      }}
      style={{
        padding: '18px 20px',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: barColor }} />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {label}
          </div>
          <div className="tabular-nums" style={{ fontSize: 25, fontWeight: 700, color: 'var(--primary)', marginTop: 6, lineHeight: 1.15, letterSpacing: '-0.02em' }}>
            {value}
          </div>
          {sub && (
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 5 }}>{sub}</div>
          )}
          {trend !== undefined && trend !== 0 && (
            <div
              style={{
                marginTop: 8,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 12,
                fontWeight: 600,
                color: trendPositive ? 'var(--accent)' : 'var(--primary)',
              }}
            >
              {trendPositive ? <IconTrendUp size={13} /> : <IconArrowDown size={13} />}
              <span>{Math.abs(trend)}% vs last month</span>
            </div>
          )}
        </div>
        {icon && (
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 8,
              background: iconBg,
              color: iconColor,
              border: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {icon}
          </div>
        )}
      </div>
    </div>
  )
}
