import { IconAlert, IconCheck, IconClock, IconClose } from './ui/Icons'

interface Props {
  status: 'paid' | 'pending' | 'overdue' | 'partial' | 'draft' | 'cancelled' | string
}

// Strictly 3 colors: Primary (#0F2A44), Accent (#1D5FA7), Neutral Slate/White
const CONFIG: Record<string, { label: string; bg: string; color: string; border: string; Icon?: typeof IconCheck }> = {
  paid: { label: 'Paid', bg: 'var(--primary-soft)', color: 'var(--primary)', border: 'var(--border-strong)', Icon: IconCheck },
  received: { label: 'Received', bg: 'var(--primary-soft)', color: 'var(--primary)', border: 'var(--border-strong)', Icon: IconCheck },
  partial: { label: 'Partial', bg: 'var(--accent-soft)', color: 'var(--accent)', border: 'var(--accent-border)', Icon: IconClock },
  pending: { label: 'Pending', bg: 'var(--surface)', color: 'var(--secondary-foreground)', border: 'var(--border-strong)', Icon: IconClock },
  overdue: { label: 'Overdue', bg: 'var(--primary)', color: '#FFFFFF', border: 'var(--primary)', Icon: IconAlert },
  draft: { label: 'Draft', bg: 'var(--surface-subtle)', color: 'var(--muted-foreground)', border: 'var(--border)' },
  cancelled: { label: 'Cancelled', bg: 'var(--surface-subtle)', color: 'var(--muted-foreground)', border: 'var(--border)', Icon: IconClose },
}

export default function StatusBadge({ status }: Props) {
  const key = String(status || '').toLowerCase()
  const c = CONFIG[key] ?? {
    label: status || 'Unknown',
    bg: 'var(--surface-subtle)',
    color: 'var(--secondary-foreground)',
    border: 'var(--border)',
  }
  const Icon = c.Icon
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        padding: '3px 9px',
        borderRadius: 999,
        background: c.bg,
        color: c.color,
        border: `1px solid ${c.border}`,
        fontSize: 11.5,
        fontWeight: 600,
        letterSpacing: '0.01em',
        whiteSpace: 'nowrap',
      }}
    >
      {Icon && <Icon size={11} />}
      <span>{c.label}</span>
    </span>
  )
}
