import { useMemo } from 'react'
import { parseBusinessDate } from '../services/reportService'
import type { Customer } from '../types/customers'
import type { Supplier } from '../types/suppliers'
import type { Invoice } from '../types/billing'
import type { PurchaseOrder } from '../types/purchases'
import type { NavItem } from '../App'
import { IconAlert } from './ui/Icons'

interface Props {
  customers?: Customer[]
  suppliers?: Supplier[]
  invoices?: Invoice[]
  purchases?: PurchaseOrder[]
  onNavigate?: (nav: NavItem) => void
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
}

interface OutstandingParty {
  party: string
  amount: string
  days: number
  overdue: boolean
}

export default function OutstandingPayments({
  customers = [],
  suppliers = [],
  invoices = [],
  purchases = [],
  onNavigate,
  onAction,
}: Props) {
  const { receivables, payables, totalRecv, totalPay } = useMemo(() => {
    const now = Date.now()
    const oldestUnpaidInvByParty = new Map<string, number>()
    for (const inv of invoices) {
      if (inv.status === 'cancelled' || inv.status === 'draft' || inv.balance <= 0.009) continue
      const key = inv.customer.toLowerCase()
      const dueMs = parseBusinessDate(inv.dueDate || inv.date).getTime()
      const daysPastDue = Math.floor((now - dueMs) / (1000 * 60 * 60 * 24))
      oldestUnpaidInvByParty.set(key, Math.max(oldestUnpaidInvByParty.get(key) ?? -99999, daysPastDue))
    }

    const activeDues = customers.filter(c => c.outstanding > 0.009)
    const recvList: OutstandingParty[] = activeDues.map(c => {
      const daysPast = oldestUnpaidInvByParty.get(c.name.toLowerCase()) ?? 0
      return {
        party: c.name,
        amount: `₹${c.outstanding.toLocaleString('en-IN')}`,
        days: Math.max(0, daysPast),
        overdue: daysPast > 0,
      }
    })

    const oldestUnpaidPoByParty = new Map<string, number>()
    for (const po of purchases) {
      if (po.lifecycle !== 'CONFIRMED' || po.balance <= 0.009) continue
      const key = po.supplier.toLowerCase()
      const dueMs = parseBusinessDate(po.expectedDate || po.date).getTime()
      const daysPastDue = Math.floor((now - dueMs) / (1000 * 60 * 60 * 24))
      oldestUnpaidPoByParty.set(key, Math.max(oldestUnpaidPoByParty.get(key) ?? -99999, daysPastDue))
    }

    const activePayables = suppliers.filter(s => s.outstanding > 0.009)
    const payList: OutstandingParty[] = activePayables.map(s => {
      const daysPast = oldestUnpaidPoByParty.get(s.name.toLowerCase()) ?? 0
      return {
        party: s.name,
        amount: `₹${s.outstanding.toLocaleString('en-IN')}`,
        days: Math.max(0, daysPast),
        overdue: daysPast > 0,
      }
    })

    return {
      receivables: recvList,
      payables: payList,
      totalRecv: activeDues.reduce((s, c) => s + c.outstanding, 0),
      totalPay: activePayables.reduce((s, sup) => s + sup.outstanding, 0),
    }
  }, [customers, suppliers, invoices, purchases])

  return (
    <div className="ui-card" style={{ overflow: 'hidden' }}>
      <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--primary)' }}>Outstanding Payments</div>
        <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 2 }}>Receivables & payables snapshot</div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
        <div style={{ borderRight: '1px solid var(--border)' }}>
          <div
            style={{
              padding: '10px 16px',
              background: 'var(--accent-soft)',
              borderBottom: '1px solid var(--accent-border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)' }}>To Receive</span>
            <span className="tabular-nums" style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)' }}>
              ₹{totalRecv.toLocaleString('en-IN')}
            </span>
          </div>
          {receivables.length === 0 ? (
            <div style={{ padding: '24px 16px', textAlign: 'center', fontSize: 12.5, color: 'var(--muted-foreground)' }}>
              No outstanding receivables.
            </div>
          ) : (
            receivables.map((r, i) => (
              <div
                key={r.party}
                role="button"
                tabIndex={0}
                className="ui-row"
                onClick={() => (onNavigate ? onNavigate('customers') : onAction(`Viewing ${r.party}`, 'info'))}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNavigate?.('customers') } }}
                style={{
                  padding: '10px 16px',
                  cursor: 'pointer',
                  borderBottom: i < receivables.length - 1 ? '1px solid var(--border)' : 'none',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--foreground)', flex: 1 }}>{r.party}</div>
                  <div className="tabular-nums" style={{ fontSize: 13, fontWeight: 700, color: r.overdue ? 'var(--primary)' : 'var(--foreground)', flexShrink: 0 }}>
                    {r.amount}
                  </div>
                </div>
                <div style={{ fontSize: 11, color: r.overdue ? 'var(--primary)' : 'var(--muted-foreground)', marginTop: 2, fontWeight: r.overdue ? 600 : 400, display: 'flex', alignItems: 'center', gap: 4 }}>
                  {r.overdue && <IconAlert size={11} />}
                  <span>{r.overdue ? `${r.days} day${r.days === 1 ? '' : 's'} overdue` : 'Pending receipt'}</span>
                </div>
              </div>
            ))
          )}
        </div>

        <div>
          <div
            style={{
              padding: '10px 16px',
              background: 'var(--primary-soft)',
              borderBottom: '1px solid var(--border-strong)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--primary)' }}>To Pay</span>
            <span className="tabular-nums" style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)' }}>
              ₹{totalPay.toLocaleString('en-IN')}
            </span>
          </div>
          {payables.length === 0 ? (
            <div style={{ padding: '24px 16px', textAlign: 'center', fontSize: 12.5, color: 'var(--muted-foreground)' }}>
              No outstanding payables.
            </div>
          ) : (
            payables.map((p, i) => (
              <div
                key={p.party}
                role="button"
                tabIndex={0}
                className="ui-row"
                onClick={() => (onNavigate ? onNavigate('suppliers') : onAction(`Viewing ${p.party}`, 'info'))}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNavigate?.('suppliers') } }}
                style={{
                  padding: '10px 16px',
                  cursor: 'pointer',
                  borderBottom: i < payables.length - 1 ? '1px solid var(--border)' : 'none',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--foreground)', flex: 1 }}>{p.party}</div>
                  <div className="tabular-nums" style={{ fontSize: 13, fontWeight: 700, color: p.overdue ? 'var(--primary)' : 'var(--foreground)', flexShrink: 0 }}>
                    {p.amount}
                  </div>
                </div>
                <div style={{ fontSize: 11, color: p.overdue ? 'var(--primary)' : 'var(--muted-foreground)', marginTop: 2, fontWeight: p.overdue ? 600 : 400, display: 'flex', alignItems: 'center', gap: 4 }}>
                  {p.overdue && <IconAlert size={11} />}
                  <span>{p.overdue ? `${p.days} day${p.days === 1 ? '' : 's'} overdue` : 'Pending payment'}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
