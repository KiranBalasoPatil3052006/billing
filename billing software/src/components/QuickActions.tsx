import { useMemo } from 'react'
import type { Invoice } from '../types/billing'
import type { StockItem } from '../types/inventory'
import type { NavItem } from '../App'
import {
  IconAdjust,
  IconArrowDown,
  IconCart,
  IconInvoice,
  IconPrinter,
  IconUser,
} from './ui/Icons'

interface Props {
  invoices?: Invoice[]
  products?: StockItem[]
  revenue?: number
  receivables?: number
  profit?: number
  onNavigate?: (nav: NavItem) => void
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
  onQuickAction?: (action: string) => void
}

const ACTIONS = [
  { label: 'New Invoice', Icon: IconInvoice, desc: 'Create & print', quickAction: 'new-invoice', featured: true },
  { label: 'New Customer', Icon: IconUser, desc: 'Add to directory', quickAction: 'new-customer', featured: false },
  { label: 'Receive Payment', Icon: IconArrowDown, desc: 'Record receipt', quickAction: 'receive-payment', featured: false },
  { label: 'Purchase Entry', Icon: IconCart, desc: 'Record purchase', quickAction: 'purchase-entry', featured: false },
  { label: 'Print Reports', Icon: IconPrinter, desc: 'PDF or Excel', quickAction: 'print-reports', featured: false },
  { label: 'Stock Adjustment', Icon: IconAdjust, desc: 'Update stock', quickAction: 'stock-adjustment', featured: false },
]

export default function QuickActions({
  invoices = [],
  products = [],
  revenue = 0,
  receivables = 0,
  profit = 0,
  onNavigate,
  onAction,
  onQuickAction,
}: Props) {
  const recentInvoices = invoices.slice(0, 4)

  const healthMetrics = useMemo(() => {
    const collectionRate = revenue > 0 ? Math.round(((revenue - receivables) / revenue) * 100) : 0
    const healthyCount = products.filter(p => p.stock >= p.minStock && p.stock > 0).length
    const healthyStockRatio = products.length > 0 ? Math.round((healthyCount / products.length) * 100) : 0
    const margin = revenue > 0 ? Math.round((profit / revenue) * 100) : 0
    return [
      { label: 'Collection Rate', value: Math.max(0, Math.min(100, collectionRate)) },
      { label: 'Healthy Stock Ratio', value: Math.max(0, Math.min(100, healthyStockRatio)) },
      { label: 'Profit Margin', value: Math.max(0, Math.min(100, margin)) },
    ]
  }, [products, revenue, receivables, profit])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="ui-card" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '16px 18px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--primary)' }}>Quick Actions</div>
          <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 2 }}>Common operations</div>
        </div>
        <div style={{ padding: '12px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {ACTIONS.map(({ label, Icon, desc, quickAction, featured }) => (
            <button
              key={label}
              type="button"
              onClick={() => (onQuickAction ? onQuickAction(quickAction) : onAction(label + ' opened', 'info'))}
              className="ui-card-interactive"
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: 8,
                padding: '12px',
                borderRadius: 8,
                background: featured ? 'var(--accent-soft)' : 'var(--surface)',
                borderColor: featured ? 'var(--accent-border)' : 'var(--border)',
                fontFamily: 'inherit',
                textAlign: 'left',
              }}
            >
              <span
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 6,
                  background: featured ? 'var(--accent)' : 'var(--surface-subtle)',
                  color: featured ? '#FFFFFF' : 'var(--primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon size={15} />
              </span>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--primary)', lineHeight: 1.2 }}>{label}</div>
                <div style={{ fontSize: 11, color: 'var(--muted-foreground)', marginTop: 2 }}>{desc}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="ui-card" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '16px 18px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--primary)' }}>Recent Activity</div>
        </div>
        <div>
          {recentInvoices.length === 0 ? (
            <div style={{ padding: '20px 18px', fontSize: 12.5, color: 'var(--muted-foreground)', textAlign: 'center' }}>
              No recent activity recorded.
            </div>
          ) : (
            recentInvoices.map((inv, i) => (
              <div
                key={inv.id}
                role="button"
                tabIndex={0}
                className="ui-row"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  padding: '11px 18px',
                  borderBottom: i < recentInvoices.length - 1 ? '1px solid var(--border)' : 'none',
                  cursor: 'pointer',
                }}
                onClick={() => (onNavigate ? onNavigate('billing') : onAction(`Viewing ${inv.id}`, 'info'))}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNavigate?.('billing') } }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent)', flexShrink: 0 }} />
                  <span style={{ fontSize: 12.5, color: 'var(--foreground)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {inv.id} — {inv.customer}
                  </span>
                </div>
                <span className="tabular-nums" style={{ fontSize: 12, fontWeight: 600, color: 'var(--secondary-foreground)', flexShrink: 0 }}>
                  ₹{inv.total.toLocaleString('en-IN')}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      <div
        style={{
          background: 'var(--primary)',
          borderRadius: 10,
          padding: '18px',
          color: '#FFFFFF',
          border: '1px solid var(--primary)',
        }}
      >
        <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 14 }}>Business Health</div>
        {healthMetrics.map((m, idx) => (
          <div key={m.label} style={{ marginBottom: idx < healthMetrics.length - 1 ? 12 : 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5, color: 'rgba(255,255,255,0.85)' }}>
              <span>{m.label}</span>
              <span className="tabular-nums" style={{ fontWeight: 600, color: '#FFFFFF' }}>{m.value}%</span>
            </div>
            <div style={{ height: 5, background: 'rgba(255,255,255,0.18)', borderRadius: 999, overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  borderRadius: 999,
                  background: idx === 1 ? '#FFFFFF' : 'var(--accent)',
                  width: m.value + '%',
                  transition: 'width 0.4s ease',
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
