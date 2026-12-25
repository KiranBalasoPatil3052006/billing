import type { NavItem } from '../App'
import { useAuth } from '../auth/AuthContext'
import { getInitials } from '../constants/employees'
import {
  BrandMark,
  IconAdjust,
  IconArrowDown,
  IconArrowUp,
  IconBox,
  IconBriefcase,
  IconCart,
  IconChart,
  IconDashboard,
  IconFactory,
  IconInvoice,
  IconLedger,
  IconLogout,
  IconPlus,
  IconPrinter,
  IconSettings,
  IconUsers,
} from './ui/Icons'

const NAV_ITEMS: { id: NavItem; label: string; Icon: typeof IconDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', Icon: IconDashboard },
  { id: 'billing', label: 'Billing', Icon: IconInvoice },
  { id: 'inventory', label: 'Inventory', Icon: IconBox },
  { id: 'purchases', label: 'Purchases', Icon: IconCart },
  { id: 'customers', label: 'Customers', Icon: IconUsers },
  { id: 'suppliers', label: 'Suppliers', Icon: IconFactory },
  { id: 'accounts', label: 'Accounts', Icon: IconLedger },
  { id: 'reports', label: 'Reports', Icon: IconChart },
  { id: 'employees', label: 'Employees', Icon: IconBriefcase },
]

const QUICK_ACTIONS = [
  { label: 'New Invoice', Icon: IconPlus, action: 'new-invoice' },
  { label: 'New Customer', Icon: IconPlus, action: 'new-customer' },
  { label: 'Receive Payment', Icon: IconArrowDown, action: 'receive-payment' },
  { label: 'Purchase Entry', Icon: IconArrowUp, action: 'purchase-entry' },
  { label: 'Stock Adjustment', Icon: IconAdjust, action: 'stock-adjustment' },
  { label: 'Print Reports', Icon: IconPrinter, action: 'print-reports' },
]

interface Props {
  activeNav: NavItem
  onNavigate: (nav: NavItem) => void
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
  onQuickAction?: (action: string) => void
  onLogout?: () => void
}

export default function Sidebar({ activeNav, onNavigate, onAction, onQuickAction, onLogout }: Props) {
  const { session } = useAuth()
  const user = session?.user
  const displayName = user?.displayName || 'User'
  const roleLabel = user?.role || 'Member'
  const initials = getInitials(displayName)
  const isSettingsActive = activeNav === 'settings'

  return (
    <aside
      style={{
        width: 232,
        background: 'var(--sidebar)',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        flexShrink: 0,
        userSelect: 'none',
        borderRight: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      {/* Clean Minimal Brand Mark */}
      <div
        style={{
          padding: '18px 16px',
          borderBottom: '1px solid rgba(255,255,255,0.1)',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <div
          style={{
            width: 34,
            height: 34,
            borderRadius: 8,
            flexShrink: 0,
            background: 'rgba(255,255,255,0.12)',
            border: '1px solid rgba(255,255,255,0.18)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#FFFFFF',
          }}
        >
          <BrandMark size={18} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ color: '#FFFFFF', fontSize: 14.5, fontWeight: 700, lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            Murali Traders
          </div>
          <div style={{ color: 'rgba(255,255,255,0.68)', fontSize: 11, fontWeight: 400, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            Pipes & Tubes Trading
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav aria-label="Main Navigation" style={{ flex: 1, overflowY: 'auto', padding: '12px 10px 8px' }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,0.52)', letterSpacing: '0.07em', padding: '4px 10px 6px', textTransform: 'uppercase' }}>
          Workspace
        </div>
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeNav === id
          return (
            <button
              key={id}
              type="button"
              data-testid={`nav-${id}`}
              aria-current={isActive ? 'page' : undefined}
              className="ui-nav-item"
              onClick={() => onNavigate(id)}
              style={{ marginBottom: 2 }}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    width: 3,
                    height: 18,
                    background: '#FFFFFF',
                    borderRadius: '0 2px 2px 0',
                  }}
                />
              )}
              <Icon size={16} style={{ opacity: isActive ? 1 : 0.78, flexShrink: 0 }} />
              <span>{label}</span>
            </button>
          )
        })}

        {/* Quick Actions */}
        <div style={{ marginTop: 18 }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,0.52)', letterSpacing: '0.07em', padding: '4px 10px 6px', textTransform: 'uppercase' }}>
            Quick Actions
          </div>
          {QUICK_ACTIONS.map(({ label, Icon, action }) => (
            <button
              key={action}
              type="button"
              className="ui-quick-item"
              onClick={() => (onQuickAction ? onQuickAction(action) : onAction(`${label} opened`, 'info'))}
              style={{ marginBottom: 1 }}
            >
              <span
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 5,
                  border: '1px solid rgba(255,255,255,0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Icon size={12} />
              </span>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* Footer: Settings, Logout & User */}
      <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', padding: '10px' }}>
        <button
          type="button"
          data-testid="nav-settings"
          aria-current={isSettingsActive ? 'page' : undefined}
          className="ui-nav-item"
          onClick={() => onNavigate('settings')}
          style={{ marginBottom: 2 }}
        >
          {isSettingsActive && (
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: 0,
                top: '50%',
                transform: 'translateY(-50%)',
                width: 3,
                height: 18,
                background: '#FFFFFF',
                borderRadius: '0 2px 2px 0',
              }}
            />
          )}
          <IconSettings size={16} style={{ flexShrink: 0 }} />
          <span>Settings</span>
        </button>

        <button
          type="button"
          data-testid="logout"
          className="ui-nav-item"
          onClick={() => (onLogout ? onLogout() : onAction('Logged out successfully', 'info'))}
        >
          <IconLogout size={16} style={{ flexShrink: 0 }} />
          <span>Logout</span>
        </button>

        <div
          style={{
            marginTop: 8,
            padding: '10px',
            borderRadius: 6,
            background: 'rgba(255,255,255,0.07)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <div
            style={{
              width: 30,
              height: 30,
              borderRadius: '50%',
              background: 'var(--accent)',
              border: '1px solid rgba(255,255,255,0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 11.5,
              fontWeight: 700,
              color: '#FFFFFF',
              flexShrink: 0,
            }}
          >
            {initials}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: '#FFFFFF', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {displayName}
            </div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.68)' }}>{roleLabel}</div>
          </div>
        </div>
      </div>
    </aside>
  )
}
