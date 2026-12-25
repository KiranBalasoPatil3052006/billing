import type { Toast } from '../App'
import { IconAlert, IconCheck, IconClose, IconInfo } from './ui/Icons'

const ICONS: Record<Toast['type'], typeof IconCheck> = {
  success: IconCheck,
  info: IconInfo,
  warning: IconAlert,
  error: IconClose,
}

const STYLES: Record<Toast['type'], { accent: string; bg: string }> = {
  success: { accent: 'var(--accent)', bg: 'var(--accent)' },
  info: { accent: 'var(--accent)', bg: 'var(--accent-soft)' },
  warning: { accent: 'var(--primary)', bg: 'var(--primary-soft)' },
  error: { accent: 'var(--primary)', bg: 'var(--primary)' },
}

interface Props {
  toasts: Toast[]
  onDismiss: (id: number) => void
}

export default function ToastContainer({ toasts, onDismiss }: Props) {
  if (toasts.length === 0) return null

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      style={{
        position: 'fixed',
        bottom: 20,
        right: 20,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        zIndex: 9999,
        maxWidth: 360,
        width: '100%',
      }}
    >
      {toasts.map(toast => {
        const Icon = ICONS[toast.type]
        const s = STYLES[toast.type]
        const filled = toast.type === 'success' || toast.type === 'error'
        return (
          <div
            key={toast.id}
            role={toast.type === 'error' ? 'alert' : 'status'}
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--border-strong)',
              borderLeft: `3px solid ${s.accent}`,
              borderRadius: 8,
              padding: '12px 14px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10,
              boxShadow: 'var(--shadow-lg)',
              animation: 'slideIn 0.18s ease',
            }}
          >
            <div
              style={{
                width: 22,
                height: 22,
                borderRadius: '50%',
                background: s.bg,
                color: filled ? '#FFFFFF' : s.accent,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Icon size={12} />
            </div>
            <div style={{ flex: 1, fontSize: 13, color: 'var(--foreground)', fontWeight: 500, paddingTop: 1, lineHeight: 1.4 }}>
              {toast.message}
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => onDismiss(toast.id)}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--muted-foreground)',
                padding: 2,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 4,
                flexShrink: 0,
              }}
            >
              <IconClose size={14} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
