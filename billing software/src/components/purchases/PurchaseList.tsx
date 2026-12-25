import { useEffect, useMemo, useState } from 'react'
import type { PurchaseOrder, PurchaseStatus } from '../../types/purchases'
import { parseBusinessDate } from '../../services/reportService'
import { roundMoney } from '../../domain/calculations'

const PAGE_SIZE = 15

const TABS: { id: PurchaseStatus | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'received', label: 'Received' },
  { id: 'pending', label: 'Pending' },
  { id: 'partial', label: 'Partial' },
  { id: 'cancelled', label: 'Cancelled' },
]

const STATUS_CONFIG: Record<string, { label: string; bg: string; color: string }> = {
  received: { label: 'Received', bg: '#E8EDF2', color: '#0F2A44' },
  pending: { label: 'Pending', bg: '#EEF4FB', color: '#0F2A44' },
  partial: { label: 'Partial', bg: '#EEF4FB', color: '#1D5FA7' },
  cancelled: { label: 'Cancelled', bg: '#F1F5F9', color: '#64748B' },
}

const DATE_FILTERS = ['All Time', 'This Month', 'Last Month', 'This Quarter'] as const

interface Props {
  purchases: PurchaseOrder[]
  onView: (order: PurchaseOrder) => void
  onNewPO: () => void
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
}

function matchesDateFilter(dateStr: string, filter: string): boolean {
  if (filter === 'All Time') return true
  const dt = parseBusinessDate(dateStr)
  const now = new Date()
  if (filter === 'This Month') {
    return dt.getFullYear() === now.getFullYear() && dt.getMonth() === now.getMonth()
  }
  if (filter === 'Last Month') {
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    return dt.getFullYear() === prev.getFullYear() && dt.getMonth() === prev.getMonth()
  }
  if (filter === 'This Quarter') {
    const qStartMonth = Math.floor(now.getMonth() / 3) * 3
    const start = new Date(now.getFullYear(), qStartMonth, 1).getTime()
    const end = new Date(now.getFullYear(), qStartMonth + 3, 0, 23, 59, 59, 999).getTime()
    return dt.getTime() >= start && dt.getTime() <= end
  }
  return true
}

export default function PurchaseList({ purchases, onView, onNewPO }: Props) {
  const [activeTab, setActiveTab] = useState<PurchaseStatus | 'all'>('all')
  const [search, setSearch] = useState('')
  const [dateFilter, setDateFilter] = useState<string>('All Time')
  const [hoveredRow, setHoveredRow] = useState<string | null>(null)
  const [page, setPage] = useState(1)

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: purchases.length }
    for (const po of purchases) {
      c[po.status] = (c[po.status] || 0) + 1
    }
    return c
  }, [purchases])

  const filtered = useMemo(() => {
    let list = purchases.filter(p => matchesDateFilter(p.date, dateFilter))
    if (activeTab !== 'all') list = list.filter(p => p.status === activeTab)
    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter(p => p.id.toLowerCase().includes(q) || p.supplier.toLowerCase().includes(q))
    }
    return list
  }, [activeTab, search, dateFilter, purchases])

  const summary = useMemo(() => {
    const active = filtered.filter(po => po.status !== 'cancelled')
    const totalPurchased = roundMoney(active.reduce((s, po) => s + po.total, 0))
    const paid = roundMoney(active.reduce((s, po) => s + po.paid, 0))
    const due = roundMoney(active.reduce((s, po) => s + po.balance, 0))
    const supplierCount = new Set(active.map(po => po.supplier.toLowerCase())).size
    return { totalPurchased, paid, due, supplierCount, count: active.length }
  }, [filtered])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filtered.slice(start, start + PAGE_SIZE)
  }, [filtered, page])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
      <div
        style={{
          background: '#FFFFFF',
          borderRadius: 10,
          border: '1px solid var(--border)',
          boxShadow: '0 1px 4px rgba(0,0,0,0.05)',
          overflow: 'hidden',
        }}
      >
        {/* Dynamic KPI Strip */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', borderBottom: '1px solid var(--border)' }}>
          {[
            { label: `Total Purchased (${dateFilter})`, value: `₹${summary.totalPurchased.toLocaleString('en-IN')}`, sub: `${summary.count} active order${summary.count === 1 ? '' : 's'}`, color: 'var(--primary)' },
            { label: 'Amount Paid', value: `₹${summary.paid.toLocaleString('en-IN')}`, sub: 'settled', color: 'var(--success)' },
            { label: 'Amount Due', value: `₹${summary.due.toLocaleString('en-IN')}`, sub: 'payable', color: 'var(--warning)' },
            { label: 'Suppliers', value: String(summary.supplierCount), sub: 'in selected period', color: 'var(--accent)' },
          ].map((k, i, arr) => (
            <div
              key={k.label}
              style={{
                padding: '14px 20px',
                borderRight: i < arr.length - 1 ? '1px solid var(--border)' : 'none',
              }}
            >
              <div style={{ fontSize: 11.5, color: 'var(--muted-foreground)', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {k.label}
              </div>
              <div style={{ fontSize: 22, fontWeight: 700, color: k.color, marginTop: 4 }}>{k.value}</div>
              <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 2 }}>{k.sub}</div>
            </div>
          ))}
        </div>

        {/* Tabs + Toolbar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, padding: '0 20px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 0 }}>
            {TABS.map(tab => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id)
                  setPage(1)
                }}
                style={{
                  padding: '12px 16px',
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: activeTab === tab.id ? 600 : 400,
                  color: activeTab === tab.id ? 'var(--accent)' : 'var(--muted-foreground)',
                  borderBottom: activeTab === tab.id ? '2px solid var(--accent)' : '2px solid transparent',
                  fontFamily: 'inherit',
                  transition: 'color 0.1s',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                {tab.label}
                {counts[tab.id] > 0 && (
                  <span
                    style={{
                      padding: '1px 7px',
                      borderRadius: 20,
                      fontSize: 11,
                      fontWeight: 600,
                      background: activeTab === tab.id ? 'var(--accent)' : 'var(--muted)',
                      color: activeTab === tab.id ? '#FFFFFF' : 'var(--muted-foreground)',
                    }}
                  >
                    {counts[tab.id]}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '8px 0' }}>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted-foreground)', fontSize: 13 }}></span>
              <input
                value={search}
                onChange={e => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="Search PO, supplier..."
                style={{
                  height: 32,
                  paddingLeft: 12,
                  paddingRight: 10,
                  width: 200,
                  border: '1px solid var(--border)',
                  borderRadius: 6,
                  outline: 'none',
                  fontSize: 12.5,
                  fontFamily: 'inherit',
                  background: 'var(--background)',
                  color: 'var(--foreground)',
                }}
                onFocus={e => (e.currentTarget.style.borderColor = 'var(--accent)')}
                onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')}
              />
            </div>

            <select
              value={dateFilter}
              onChange={e => {
                setDateFilter(e.target.value)
                setPage(1)
              }}
              style={{
                height: 32,
                padding: '0 8px',
                border: '1px solid var(--border)',
                borderRadius: 6,
                outline: 'none',
                fontSize: 12.5,
                color: 'var(--foreground)',
                background: 'var(--background)',
                fontFamily: 'inherit',
                cursor: 'pointer',
              }}
            >
              {DATE_FILTERS.map(f => (
                <option key={f}>{f}</option>
              ))}
            </select>

            <button
              data-testid="purchase-new-action"
              onClick={onNewPO}
              style={{
                height: 32,
                padding: '0 14px',
                background: 'var(--accent)',
                color: '#FFFFFF',
                border: 'none',
                borderRadius: 6,
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: 600,
                fontFamily: 'inherit',
                display: 'flex',
                alignItems: 'center',
                gap: 5,
              }}
              onMouseEnter={e => (e.currentTarget.style.opacity = '0.88')}
              onMouseLeave={e => (e.currentTarget.style.opacity = '1')}
            >
              + New Purchase
            </button>
          </div>
        </div>

        {/* Table */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: 100 }} />
              <col />
              <col style={{ width: 110 }} />
              <col style={{ width: 110 }} />
              <col style={{ width: 120 }} />
              <col style={{ width: 100 }} />
              <col style={{ width: 100 }} />
              <col style={{ width: 110 }} />
              <col style={{ width: 90 }} />
              <col style={{ width: 130 }} />
            </colgroup>
            <thead>
              <tr style={{ background: 'var(--background)' }}>
                {['PO #', 'Supplier', 'Date', 'Expected Date', 'Amount', 'Paid', 'Balance', 'Status', 'Payment', 'Actions'].map(h => (
                  <th
                    key={h}
                    style={{
                      padding: '9px 12px',
                      textAlign: 'left',
                      fontSize: 11.5,
                      fontWeight: 600,
                      color: 'var(--muted-foreground)',
                      letterSpacing: '0.03em',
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
              {paginated.length === 0 && (
                <tr>
                  <td colSpan={10} style={{ padding: '40px', textAlign: 'center', color: 'var(--muted-foreground)', fontSize: 14 }}>
                    No purchase orders found
                  </td>
                </tr>
              )}
              {paginated.map(po => {
                const isHovered = hoveredRow === po.id
                const sc = STATUS_CONFIG[po.status] ?? { label: po.status, bg: '#F1F5F9', color: '#475569' }
                const canPay = po.lifecycle === 'CONFIRMED' && po.balance > 0.009 && po.status !== 'cancelled'
                return (
                  <tr
                    data-testid={`purchase-row-${po.id}`}
                    key={po.id}
                    onMouseEnter={() => setHoveredRow(po.id)}
                    onMouseLeave={() => setHoveredRow(null)}
                    style={{
                      background: isHovered ? '#F1F5F9' : '#FFFFFF',
                      borderBottom: '1px solid var(--border)',
                      transition: 'background 0.1s',
                    }}
                  >
                    <td style={{ padding: '11px 12px' }}>
                      <span
                        onClick={() => onView(po)}
                        style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)', cursor: 'pointer' }}
                      >
                        {po.id}
                      </span>
                    </td>
                    <td style={{ padding: '11px 12px', overflow: 'hidden' }}>
                      <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--foreground)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {po.supplier}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--muted-foreground)', marginTop: 1 }}>{po.phone}</div>
                    </td>
                    <td style={{ padding: '11px 12px', fontSize: 12.5, color: 'var(--muted-foreground)', whiteSpace: 'nowrap' }}>{po.date}</td>
                    <td style={{ padding: '11px 12px', fontSize: 12.5, whiteSpace: 'nowrap', color: po.status === 'pending' ? 'var(--warning)' : 'var(--muted-foreground)', fontWeight: po.status === 'pending' ? 600 : 400 }}>
                      {po.expectedDate || '—'}
                    </td>
                    <td style={{ padding: '11px 12px', fontSize: 13, fontWeight: 700, color: 'var(--foreground)', whiteSpace: 'nowrap' }}>
                      ₹{po.total.toLocaleString('en-IN')}
                    </td>
                    <td style={{ padding: '11px 12px', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', color: po.paid > 0 ? 'var(--success)' : 'var(--muted-foreground)' }}>
                      {po.paid > 0 ? `₹${po.paid.toLocaleString('en-IN')}` : '—'}
                    </td>
                    <td style={{ padding: '11px 12px', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', color: po.balance > 0 && po.status !== 'cancelled' ? 'var(--danger)' : 'var(--success)' }}>
                      {po.status === 'cancelled' ? '—' : po.balance > 0 ? `₹${po.balance.toLocaleString('en-IN')}` : <span style={{ color: 'var(--success)' }}>Settled</span>}
                    </td>
                    <td style={{ padding: '11px 12px' }}>
                      <span style={{ display: 'inline-block', padding: '2px 10px', borderRadius: 20, fontSize: 11.5, fontWeight: 600, background: sc.bg, color: sc.color }}>
                        {sc.label}
                      </span>
                    </td>
                    <td style={{ padding: '11px 12px', fontSize: 12, color: 'var(--muted-foreground)' }}>
                      {po.paymentMode === '—' ? <span style={{ color: '#CBD5E1' }}>—</span> : po.paymentMode}
                    </td>
                    <td style={{ padding: '11px 12px' }}>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <ABtn label="View" onClick={() => onView(po)} testId="purchase-view-action" />
                        {canPay && (
                          <ABtn label="Pay" onClick={() => onView(po)} accent testId={`purchase-payment-action-${po.id}`} />
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '10px 20px',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: 12,
            color: 'var(--muted-foreground)',
            background: 'var(--background)',
          }}
        >
          <span>
            {filtered.length === 0
              ? 'Showing 0 purchase orders'
              : `Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, filtered.length)} of ${filtered.length} purchase order${filtered.length === 1 ? '' : 's'}`}
          </span>
          {totalPages > 1 && (
            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <button disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))} style={pageBtn(page === 1)}>
                ‹
              </button>
              <span style={{ padding: '0 8px', fontWeight: 600 }}>
                {page} / {totalPages}
              </span>
              <button disabled={page === totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))} style={pageBtn(page === totalPages)}>
                ›
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

const pageBtn = (disabled: boolean): React.CSSProperties => ({
  width: 28,
  height: 28,
  borderRadius: 5,
  border: '1px solid var(--border)',
  background: '#FFFFFF',
  color: 'var(--foreground)',
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.5 : 1,
  fontSize: 13,
  fontFamily: 'inherit',
})

function ABtn({ label, onClick, accent, testId }: { label: string; onClick: () => void; accent?: boolean; testId?: string }) {
  return (
    <button
      data-testid={testId}
      onClick={onClick}
      style={{
        padding: '4px 9px',
        borderRadius: 5,
        border: accent ? 'none' : '1px solid var(--border)',
        background: accent ? 'var(--accent)' : 'transparent',
        color: accent ? '#FFFFFF' : 'var(--foreground)',
        cursor: 'pointer',
        fontSize: 11.5,
        fontFamily: 'inherit',
        fontWeight: 500,
      }}
      onMouseEnter={e => (e.currentTarget.style.opacity = '0.8')}
      onMouseLeave={e => (e.currentTarget.style.opacity = '1')}
    >
      {label}
    </button>
  )
}
