import StatusBadge from './StatusBadge'
import type { Invoice } from '../types/billing'
import type { NavItem } from '../App'
import { IconArrowRight } from './ui/Icons'

interface Props {
  invoices?: Invoice[]
  onNavigate?: (nav: NavItem) => void
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
}

export default function RecentInvoices({ invoices = [], onNavigate, onAction }: Props) {
  const recent = invoices.slice(0, 7)

  return (
    <div className="ui-card" style={{ overflow: 'hidden' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '16px 20px',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--primary)' }}>Recent Invoices</div>
          <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 2 }}>
            {recent.length > 0 ? `Showing ${recent.length} latest invoices` : 'No invoices recorded yet'}
          </div>
        </div>
        <button
          type="button"
          className="ui-btn ui-btn-ghost"
          onClick={() => (onNavigate ? onNavigate('billing') : onAction('Opening billing page', 'info'))}
          style={{ height: 32, padding: '0 10px', fontSize: 12.5 }}
        >
          <span>View All</span>
          <IconArrowRight size={13} />
        </button>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--background)' }}>
              {['Invoice #', 'Customer', 'Date', 'Due Date', 'Amount', 'Status', 'Action'].map((h, i) => (
                <th
                  key={h}
                  style={{
                    padding: '10px 16px',
                    textAlign: i === 4 ? 'right' : 'left',
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: 'var(--muted-foreground)',
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                    borderBottom: '1px solid var(--border)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {recent.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--muted-foreground)', fontSize: 13 }}>
                  No recent invoices found. Create a new invoice to get started.
                </td>
              </tr>
            ) : (
              recent.map(inv => {
                const isDue = inv.status === 'pending' || inv.status === 'overdue'
                return (
                  <tr key={inv.id} className="ui-row" style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '11px 16px', fontSize: 13, fontWeight: 600, color: 'var(--accent)', whiteSpace: 'nowrap' }}>
                      {inv.id}
                    </td>
                    <td style={{ padding: '11px 16px', fontSize: 13, color: 'var(--foreground)', fontWeight: 500, maxWidth: 200 }}>
                      {inv.customer}
                    </td>
                    <td style={{ padding: '11px 16px', fontSize: 12.5, color: 'var(--muted-foreground)', whiteSpace: 'nowrap' }}>
                      {inv.date}
                    </td>
                    <td
                      style={{
                        padding: '11px 16px',
                        fontSize: 12.5,
                        color: isDue ? 'var(--primary)' : 'var(--muted-foreground)',
                        whiteSpace: 'nowrap',
                        fontWeight: isDue ? 600 : 400,
                      }}
                    >
                      {inv.dueDate || inv.date}
                    </td>
                    <td style={{ padding: '11px 16px', fontSize: 13, fontWeight: 600, color: 'var(--foreground)', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      ₹{inv.total.toLocaleString('en-IN')}
                    </td>
                    <td style={{ padding: '11px 16px' }}>
                      <StatusBadge status={inv.status} />
                    </td>
                    <td style={{ padding: '11px 16px' }}>
                      <button
                        type="button"
                        className="ui-btn ui-btn-outline"
                        onClick={() => (onNavigate ? onNavigate('billing') : onAction(`Open Billing to view ${inv.id}`, 'info'))}
                        style={{ height: 28, padding: '0 10px', fontSize: 12 }}
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
