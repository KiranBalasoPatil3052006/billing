import { useState, useMemo, useEffect } from 'react'
import StatusBadge from '../StatusBadge'
import type { Invoice, InvoiceStatus } from '../../types/billing'
import { parseBusinessDate } from '../../services/reportService'
import { roundMoney } from '../../domain/calculations'

const PAGE_SIZE = 15

const TABS: { id: InvoiceStatus | 'all'; label: string }[] = [
  { id: 'all', label: 'All Invoices' },
  { id: 'pending', label: 'Pending' },
  { id: 'paid', label: 'Paid' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'partial', label: 'Partial' },
  { id: 'draft', label: 'Draft' },
  { id: 'cancelled', label: 'Cancelled' },
]

interface Props {
  loading?: boolean
  onNewInvoice: () => void
  onViewInvoice: (inv: Invoice) => void
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
  invoices: Invoice[]
}

export default function InvoiceList({ loading = false, onNewInvoice, onViewInvoice, invoices }: Props) {
  const [activeTab, setActiveTab] = useState<InvoiceStatus | 'all'>('all')
  const [search, setSearch] = useState('')
  const [sortField, setSortField] = useState<'date' | 'amount' | 'customer'>('date')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  const [hoveredRow, setHoveredRow] = useState<string | null>(null)
  const [page, setPage] = useState(1)

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: invoices.length }
    for (const inv of invoices) {
      c[inv.status] = (c[inv.status] || 0) + 1
    }
    return c
  }, [invoices])

  const kpis = useMemo(() => {
    const active = invoices.filter(i => i.status !== 'cancelled' && i.status !== 'draft')
    const totalInvoiced = roundMoney(active.reduce((s, i) => s + i.total, 0))
    const collected = roundMoney(active.reduce((s, i) => s + i.paid, 0))
    const outstanding = roundMoney(active.reduce((s, i) => s + i.balance, 0))
    const today = Date.now()
    const overdueList = active.filter(i => {
      if (i.balance <= 0.009) return false
      if (i.status === 'overdue') return true
      const dueMs = parseBusinessDate(i.dueDate || i.date).getTime()
      return dueMs > 0 && dueMs < today
    })
    const overdueTotal = roundMoney(overdueList.reduce((s, i) => s + i.balance, 0))
    const partyCount = new Set(active.filter(i => i.balance > 0.009).map(i => i.customer.toLowerCase())).size
    const paidCount = active.filter(i => i.status === 'paid').length
    return { activeCount: active.length, totalInvoiced, collected, paidCount, outstanding, partyCount, overdueTotal, overdueCount: overdueList.length }
  }, [invoices])

  const filtered = useMemo(() => {
    let list = invoices
    if (activeTab !== 'all') list = list.filter(i => i.status === activeTab)
    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter(i => i.id.toLowerCase().includes(q) || i.customer.toLowerCase().includes(q))
    }
    list = [...list].sort((a, b) => {
      let cmp = 0
      if (sortField === 'customer') cmp = a.customer.localeCompare(b.customer)
      else if (sortField === 'amount') cmp = a.total - b.total
      else cmp = parseBusinessDate(a.date).getTime() - parseBusinessDate(b.date).getTime() || a.id.localeCompare(b.id)
      return sortDir === 'asc' ? cmp : -cmp
    })
    return list
  }, [activeTab, search, sortField, sortDir, invoices])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filtered.slice(start, start + PAGE_SIZE)
  }, [filtered, page])

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) setSortDir(d => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortField(field)
      setSortDir('desc')
    }
  }

  const SortIcon = ({ field }: { field: typeof sortField }) =>
    sortField === field ? (
      <span style={{ fontSize: 11, marginLeft: 3 }}>{sortDir === 'asc' ? '▲' : '▼'}</span>
    ) : (
      <span style={{ fontSize: 11, marginLeft: 3, opacity: 0.3 }}>▼</span>
    )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
      <div
        style={{
          background: '#FFFFFF',
          borderRadius: 10,
          border: '1px solid var(--border)',
          boxShadow: '0 1px 4px rgba(0,0,0,0.05)',
          marginBottom: 16,
          overflow: 'hidden',
        }}
      >
        {/* Dynamic KPI strip */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', borderBottom: '1px solid var(--border)' }}>
          {[
            { label: 'Total Invoiced', value: `₹${kpis.totalInvoiced.toLocaleString('en-IN')}`, sub: `${kpis.activeCount} active invoice${kpis.activeCount === 1 ? '' : 's'}`, color: 'var(--primary)' },
            { label: 'Amount Collected', value: `₹${kpis.collected.toLocaleString('en-IN')}`, sub: `${kpis.paidCount} fully paid`, color: 'var(--success)' },
            { label: 'Outstanding', value: `₹${kpis.outstanding.toLocaleString('en-IN')}`, sub: `${kpis.partyCount} part${kpis.partyCount === 1 ? 'y' : 'ies'} pending`, color: 'var(--warning)' },
            { label: 'Overdue', value: `₹${kpis.overdueTotal.toLocaleString('en-IN')}`, sub: `${kpis.overdueCount} invoice${kpis.overdueCount === 1 ? '' : 's'}`, color: 'var(--danger)' },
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

        {/* Tabs + toolbar */}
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
                  padding: '12px 14px',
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
                placeholder="Search invoice, customer..."
                style={{
                  height: 32,
                  paddingLeft: 12,
                  paddingRight: 10,
                  width: 220,
                  border: '1px solid var(--border)',
                  borderRadius: 6,
                  outline: 'none',
                  fontSize: 12.5,
                  fontFamily: 'inherit',
                  background: 'var(--background)',
                }}
                onFocus={e => (e.currentTarget.style.borderColor = 'var(--accent)')}
                onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')}
              />
            </div>
            <button
              data-testid="billing-new-invoice"
              onClick={onNewInvoice}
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
              + New Invoice
            </button>
          </div>
        </div>

        {/* Table */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: 110 }} />
              <col />
              <col style={{ width: 110 }} />
              <col style={{ width: 110 }} />
              <col style={{ width: 120 }} />
              <col style={{ width: 100 }} />
              <col style={{ width: 100 }} />
              <col style={{ width: 110 }} />
              <col style={{ width: 130 }} />
            </colgroup>
            <thead>
              <tr style={{ background: 'var(--background)' }}>
                {[
                  { label: 'Invoice #', field: null },
                  { label: 'Customer', field: 'customer' as const },
                  { label: 'Date', field: 'date' as const },
                  { label: 'Due Date', field: null },
                  { label: 'Amount', field: 'amount' as const },
                  { label: 'Balance', field: null },
                  { label: 'Status', field: null },
                  { label: 'Payment', field: null },
                  { label: 'Actions', field: null },
                ].map(h => (
                  <th
                    key={h.label}
                    onClick={h.field ? () => toggleSort(h.field!) : undefined}
                    style={{
                      padding: '9px 12px',
                      textAlign: 'left',
                      fontSize: 11.5,
                      fontWeight: 600,
                      color: 'var(--muted-foreground)',
                      letterSpacing: '0.03em',
                      textTransform: 'uppercase',
                      borderBottom: '1px solid var(--border)',
                      cursor: h.field ? 'pointer' : 'default',
                      userSelect: 'none',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {h.label}
                    {h.field && <SortIcon field={h.field} />}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} style={{ padding: '40px', textAlign: 'center', color: 'var(--muted-foreground)', fontSize: 14 }}>
                    Loading invoices...
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ padding: '40px', textAlign: 'center', color: 'var(--muted-foreground)', fontSize: 14 }}>
                    No invoices found
                  </td>
                </tr>
              ) : (
                paginated.map(inv => {
                  const isHovered = hoveredRow === inv.id
                  return (
                    <tr
                      data-testid="invoice-row"
                      key={inv.id}
                      onMouseEnter={() => setHoveredRow(inv.id)}
                      onMouseLeave={() => setHoveredRow(null)}
                      style={{
                        background: isHovered ? '#F1F5F9' : '#FFFFFF',
                        borderBottom: '1px solid var(--border)',
                        transition: 'background 0.1s',
                      }}
                    >
                      <td style={{ padding: '11px 12px' }}>
                        <span
                          data-testid="invoice-id"
                          onClick={() => onViewInvoice(inv)}
                          style={{
                            fontSize: 13,
                            fontWeight: 700,
                            color: 'var(--accent)',
                            cursor: 'pointer',
                          }}
                        >
                          {inv.id}
                        </span>
                      </td>
                      <td style={{ padding: '11px 12px', overflow: 'hidden' }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--foreground)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {inv.customer}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--muted-foreground)', marginTop: 1 }}>{inv.phone}</div>
                      </td>
                      <td style={{ padding: '11px 12px', fontSize: 12.5, color: 'var(--muted-foreground)', whiteSpace: 'nowrap' }}>{inv.date}</td>
                      <td
                        style={{
                          padding: '11px 12px',
                          fontSize: 12.5,
                          whiteSpace: 'nowrap',
                          color: inv.status === 'overdue' ? 'var(--danger)' : 'var(--muted-foreground)',
                          fontWeight: inv.status === 'overdue' ? 600 : 400,
                        }}
                      >
                        {inv.dueDate || inv.date}
                      </td>
                      <td style={{ padding: '11px 12px', fontSize: 13, fontWeight: 700, color: 'var(--foreground)', whiteSpace: 'nowrap' }}>
                        ₹{inv.total.toLocaleString('en-IN')}
                      </td>
                      <td style={{ padding: '11px 12px', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', color: inv.balance > 0 ? 'var(--danger)' : 'var(--success)' }}>
                        {inv.status === 'cancelled' ? '—' : inv.balance > 0 ? `₹${inv.balance.toLocaleString('en-IN')}` : 'Settled'}
                      </td>
                      <td style={{ padding: '11px 12px' }}>
                        <StatusBadge status={inv.status} />
                      </td>
                      <td style={{ padding: '11px 12px', fontSize: 12, color: 'var(--muted-foreground)' }}>
                        {inv.paymentMode === '—' ? <span style={{ color: '#CBD5E1' }}>—</span> : inv.paymentMode}
                      </td>
                      <td style={{ padding: '11px 12px' }}>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <ActionBtn label="View" onClick={() => onViewInvoice(inv)} />
                          {(inv.status === 'pending' || inv.status === 'partial' || inv.status === 'overdue') && inv.balance > 0 && (
                            <ActionBtn label="Collect" onClick={() => onViewInvoice(inv)} accent />
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer with real pagination */}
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
              ? 'Showing 0 invoices'
              : `Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, filtered.length)} of ${filtered.length} invoice${filtered.length === 1 ? '' : 's'}`}
          </span>
          {totalPages > 1 && (
            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <button
                disabled={page === 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}
                style={pageBtnStyle(false, page === 1)}
              >
                ‹
              </button>
              <span style={{ padding: '0 8px', fontWeight: 600 }}>
                {page} / {totalPages}
              </span>
              <button
                disabled={page === totalPages}
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                style={pageBtnStyle(false, page === totalPages)}
              >
                ›
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

const pageBtnStyle = (active: boolean, disabled = false): React.CSSProperties => ({
  width: 28,
  height: 28,
  borderRadius: 5,
  border: '1px solid var(--border)',
  background: active ? 'var(--accent)' : '#FFFFFF',
  color: active ? '#FFFFFF' : 'var(--secondary-foreground)',
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.5 : 1,
  fontSize: 13,
  fontFamily: 'inherit',
  fontWeight: active ? 600 : 400,
})

function ActionBtn({ label, onClick, accent }: { label: string; onClick: () => void; accent?: boolean }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '4px 9px',
        borderRadius: 5,
        border: accent ? 'none' : '1px solid var(--border)',
        background: accent ? 'var(--accent)' : 'transparent',
        color: accent ? '#FFFFFF' : 'var(--secondary-foreground)',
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
