import { useState, useMemo, useEffect } from 'react'
import { exportCsv } from '../../persistence/database'
import {
  CUSTOMER_GROUP_LABELS as GROUP_LABELS,
  CUSTOMER_GROUP_COLORS as GROUP_COLORS,
  CUSTOMER_STATUS_CONFIG as STATUS_CONFIG,
} from '../../constants/customers'
import type { Customer, CustomerGroup, CustomerStatus } from '../../types/customers'
import { getInitials } from '../../constants/employees'

const ALL_GROUPS: CustomerGroup[] = ['retail', 'wholesale', 'medical', 'hardware', 'hospitality', 'other']
const PAGE_SIZE = 15

interface Props {
  customers: Customer[]
  onView: (c: Customer) => void
  onAdd: () => void
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
}

export default function CustomerList({ customers, onView, onAdd, onAction }: Props) {
  const [search, setSearch] = useState('')
  const [filterGroup, setFilterGroup] = useState<CustomerGroup | 'all'>('all')
  const [filterStatus, setFilterStatus] = useState<CustomerStatus | 'all'>('all')
  const [sortField, setSortField] = useState<'name' | 'outstanding' | 'total' | 'last'>('name')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [hoveredRow, setHoveredRow] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table')
  const [page, setPage] = useState(1)

  const totalOutstanding = customers.reduce((s, c) => s + c.outstanding, 0)
  const totalBusiness = customers.reduce((s, c) => s + c.totalBusiness, 0)
  const activeCount = customers.filter(c => c.status === 'active').length
  const overdueCount = customers.filter(c => c.outstanding > 0.009).length
  const withLimit = customers.filter(c => c.creditLimit > 0)
  const avgCreditLimitUsed = withLimit.length
    ? Math.min(100, Math.round(withLimit.reduce((s, c) => s + (c.outstanding / c.creditLimit) * 100, 0) / withLimit.length))
    : 0

  const filtered = useMemo(() => {
    let list = customers
    if (filterGroup !== 'all') list = list.filter(c => c.group === filterGroup)
    if (filterStatus !== 'all') list = list.filter(c => c.status === filterStatus)
    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter(
        c =>
          c.name.toLowerCase().includes(q) ||
          c.contact.toLowerCase().includes(q) ||
          c.phone.includes(q) ||
          c.id.toLowerCase().includes(q)
      )
    }
    return [...list].sort((a, b) => {
      let cmp = 0
      if (sortField === 'name') cmp = a.name.localeCompare(b.name)
      else if (sortField === 'outstanding') cmp = a.outstanding - b.outstanding
      else if (sortField === 'total') cmp = a.totalBusiness - b.totalBusiness
      else cmp = a.lastTransaction.localeCompare(b.lastTransaction)
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [customers, search, filterGroup, filterStatus, sortField, sortDir])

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
      setSortDir('asc')
    }
  }

  const SortIcon = ({ field }: { field: typeof sortField }) =>
    sortField === field ? (
      <span style={{ fontSize: 11, marginLeft: 3 }}>{sortDir === 'asc' ? '▲' : '▼'}</span>
    ) : (
      <span style={{ fontSize: 11, marginLeft: 3, opacity: 0.3 }}>▼</span>
    )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', background: '#FFFFFF', borderRadius: 10, border: '1px solid var(--border)', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', overflow: 'hidden' }}>
        {[
          { label: 'Total Customers', value: customers.length.toString(), sub: `${activeCount} active`, color: 'var(--primary)', icon: '' },
          { label: 'Total Business', value: `₹${(totalBusiness / 100000).toFixed(2)}L`, sub: 'across all customers', color: 'var(--accent)', icon: '' },
          { label: 'Outstanding Dues', value: `₹${totalOutstanding.toLocaleString('en-IN')}`, sub: `${overdueCount} customer${overdueCount === 1 ? '' : 's'}`, color: 'var(--warning)', icon: '' },
          { label: 'Credit Limit Used', value: `${avgCreditLimitUsed}%`, sub: `${withLimit.length} with credit limit`, color: 'var(--success)', icon: '' },
        ].map((k, i, arr) => (
          <div key={k.label} style={{ padding: '16px 22px', borderRight: i < arr.length - 1 ? '1px solid var(--border)' : 'none', display: 'flex', gap: 14, alignItems: 'center' }}>
            <div style={{ width: 44, height: 44, borderRadius: 10, background: `color-mix(in srgb, ${k.color} 12%, transparent)`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>
              {k.icon}
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--muted-foreground)', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{k.label}</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: k.color, marginTop: 2 }}>{k.value}</div>
              <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 1 }}>{k.sub}</div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ background: '#FFFFFF', borderRadius: 10, border: '1px solid var(--border)', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', overflow: 'hidden' }}>
        <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 280 }}>
            <span style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', fontSize: 13, color: 'var(--muted-foreground)' }}></span>
            <input
              value={search}
              onChange={e => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Search name, phone, ID..."
              style={{ ...inputSt, paddingLeft: 12, width: '100%' }}
              onFocus={e => (e.currentTarget.style.borderColor = 'var(--accent)')}
              onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')}
            />
          </div>

          <select value={filterGroup} onChange={e => { setFilterGroup(e.target.value as CustomerGroup | 'all'); setPage(1) }} style={selSt}>
            <option value="all">All Groups</option>
            {ALL_GROUPS.map(g => (
              <option key={g} value={g}>{GROUP_LABELS[g]}</option>
            ))}
          </select>

          <select value={filterStatus} onChange={e => { setFilterStatus(e.target.value as CustomerStatus | 'all'); setPage(1) }} style={selSt}>
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="blocked">Blocked</option>
          </select>

          <div style={{ flex: 1 }} />

          <div style={{ display: 'flex', gap: 2, background: 'var(--muted)', borderRadius: 6, padding: 3 }}>
            {(['table', 'cards'] as const).map(m => (
              <button key={m} onClick={() => setViewMode(m)} style={{ padding: '5px 10px', borderRadius: 4, border: 'none', cursor: 'pointer', fontSize: 13, fontFamily: 'inherit', background: viewMode === m ? '#FFFFFF' : 'transparent', color: viewMode === m ? 'var(--foreground)' : 'var(--muted-foreground)', boxShadow: viewMode === m ? '0 1px 3px rgba(0,0,0,0.1)' : 'none' }}>
                {m === 'table' ? '☰' : '⊞'}
              </button>
            ))}
          </div>

          <button
            onClick={async () => {
              try {
                const res = await exportCsv({
                  defaultFilename: 'Customer-List.csv',
                  headers: ['ID', 'Name', 'Phone', 'City', 'State', 'Group', 'Status', 'Credit Limit', 'Outstanding'],
                  rows: customers.map(c => [c.id, c.name, c.phone, c.city, c.state, c.group, c.status, c.creditLimit, c.outstanding]),
                })
                if (!res.canceled && res.path) onAction(`Customer list exported to CSV: ${res.path}`, 'success')
              } catch (err) {
                onAction(err instanceof Error ? err.message : 'Customer export failed.', 'error')
              }
            }}
            style={btnSt}
          >
            Export
          </button>

          <button data-testid="customers-add" onClick={onAdd} style={{ ...btnSt, background: 'var(--accent)', color: '#FFFFFF', border: 'none', fontWeight: 600 }}>
            + New Customer
          </button>
        </div>

        <div style={{ padding: '8px 20px', display: 'flex', gap: 6, alignItems: 'center', borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 11.5, color: 'var(--muted-foreground)', marginRight: 4 }}>Filter:</span>
          {(['all', ...ALL_GROUPS] as const).map(g => {
            const active = filterGroup === g
            const color = g === 'all' ? { bg: '#EEF4FB', color: '#1D5FA7' } : GROUP_COLORS[g]
            const count = g === 'all' ? customers.length : customers.filter(c => c.group === g).length
            return (
              <button
                key={g}
                onClick={() => { setFilterGroup(g); setPage(1) }}
                style={{ padding: '3px 12px', borderRadius: 20, border: active ? '2px solid ' + color.color : '1px solid var(--border)', background: active ? color.bg : '#FFFFFF', color: active ? color.color : 'var(--muted-foreground)', fontSize: 12, fontWeight: active ? 600 : 400, cursor: 'pointer', fontFamily: 'inherit' }}
              >
                {g === 'all' ? 'All' : GROUP_LABELS[g]} <span style={{ opacity: 0.7 }}>({count})</span>
              </button>
            )
          })}
        </div>

        {viewMode === 'table' ? (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
              <colgroup>
                <col style={{ width: 44 }} />
                <col />
                <col style={{ width: 130 }} />
                <col style={{ width: 90 }} />
                <col style={{ width: 100 }} />
                <col style={{ width: 110 }} />
                <col style={{ width: 110 }} />
                <col style={{ width: 95 }} />
                <col style={{ width: 90 }} />
              </colgroup>
              <thead>
                <tr style={{ background: 'var(--background)' }}>
                  <th style={{ padding: '9px 12px', borderBottom: '1px solid var(--border)' }} />
                  {[
                    { label: 'Customer', field: 'name' as const },
                    { label: 'Phone', field: null },
                    { label: 'Group', field: null },
                    { label: 'Status', field: null },
                    { label: 'Outstanding', field: 'outstanding' as const },
                    { label: 'Total Business', field: 'total' as const },
                    { label: 'Last Txn', field: 'last' as const },
                    { label: 'Actions', field: null },
                  ].map(h => (
                    <th key={h.label} onClick={h.field ? () => toggleSort(h.field!) : undefined} style={{ padding: '9px 12px', textAlign: 'left', fontSize: 11.5, fontWeight: 600, color: 'var(--muted-foreground)', letterSpacing: '0.03em', textTransform: 'uppercase', borderBottom: '1px solid var(--border)', cursor: h.field ? 'pointer' : 'default', userSelect: 'none', whiteSpace: 'nowrap' }}>
                      {h.label}
                      {h.field && <SortIcon field={h.field} />}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paginated.map(c => {
                  const isHov = hoveredRow === c.id
                  const sc = STATUS_CONFIG[c.status] ?? { label: c.status, bg: '#F1F5F9', color: '#475569' }
                  const gc = GROUP_COLORS[c.group] ?? { bg: '#F1F5F9', color: '#475569' }
                  const initials = getInitials(c.name)
                  return (
                    <tr key={c.id} onMouseEnter={() => setHoveredRow(c.id)} onMouseLeave={() => setHoveredRow(null)} style={{ background: isHov ? '#F1F5F9' : '#FFFFFF', borderBottom: '1px solid var(--border)', transition: 'background 0.1s' }}>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ width: 32, height: 32, borderRadius: '50%', background: gc.bg, color: gc.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700 }}>
                          {initials}
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px', overflow: 'hidden' }}>
                        <div onClick={() => onView(c)} style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent)', cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {c.name}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--muted-foreground)', marginTop: 1 }}>{c.contact} · {c.id}</div>
                      </td>
                      <td style={{ padding: '10px 12px', fontSize: 12.5, color: 'var(--foreground)', whiteSpace: 'nowrap' }}>{c.phone}</td>
                      <td style={{ padding: '10px 12px' }}>
                        <span style={{ padding: '2px 10px', borderRadius: 20, fontSize: 11.5, fontWeight: 600, background: gc.bg, color: gc.color }}>
                          {GROUP_LABELS[c.group] ?? c.group}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <span style={{ padding: '2px 10px', borderRadius: 20, fontSize: 11.5, fontWeight: 600, background: sc.bg, color: sc.color }}>
                          {sc.label}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px', fontSize: 13, fontWeight: 700, color: c.outstanding > 0 ? 'var(--danger)' : 'var(--success)', whiteSpace: 'nowrap' }}>
                        {c.outstanding > 0 ? `₹${c.outstanding.toLocaleString('en-IN')}` : '—'}
                      </td>
                      <td style={{ padding: '10px 12px', fontSize: 13, fontWeight: 600, color: 'var(--foreground)', whiteSpace: 'nowrap' }}>
                        ₹{c.totalBusiness.toLocaleString('en-IN')}
                      </td>
                      <td style={{ padding: '10px 12px', fontSize: 12, color: 'var(--muted-foreground)', whiteSpace: 'nowrap' }}>{c.lastTransaction}</td>
                      <td style={{ padding: '10px 12px' }}>
                        <TblBtn label="View" onClick={() => onView(c)} />
                      </td>
                    </tr>
                  )
                })}
                {paginated.length === 0 && (
                  <tr>
                    <td colSpan={9} style={{ padding: 40, textAlign: 'center', color: 'var(--muted-foreground)', fontSize: 14 }}>
                      No customers found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ padding: 20, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 14 }}>
            {paginated.length === 0 ? (
              <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: 40, color: 'var(--muted-foreground)' }}>
                No customers found
              </div>
            ) : (
              paginated.map(c => <CustomerCard key={c.id} customer={c} onView={onView} />)
            )}
          </div>
        )}

        <div style={{ padding: '10px 20px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: 'var(--muted-foreground)', background: 'var(--background)' }}>
          <span>
            {filtered.length === 0
              ? 'Showing 0 customers'
              : `Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, filtered.length)} of ${filtered.length} customer${filtered.length === 1 ? '' : 's'}`}
          </span>
          {totalPages > 1 && (
            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <button disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))} style={pageBtn(page === 1)}>‹</button>
              <span style={{ padding: '0 8px', fontWeight: 600 }}>{page} / {totalPages}</span>
              <button disabled={page === totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))} style={pageBtn(page === totalPages)}>›</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function CustomerCard({ customer: c, onView }: { customer: Customer; onView: (c: Customer) => void }) {
  const gc = GROUP_COLORS[c.group] ?? { bg: '#F1F5F9', color: '#475569' }
  const sc = STATUS_CONFIG[c.status] ?? { label: c.status, bg: '#F1F5F9', color: '#475569' }
  const initials = getInitials(c.name)
  return (
    <div onClick={() => onView(c)} style={{ background: '#FFFFFF', border: '1px solid var(--border)', borderRadius: 10, padding: '16px', boxShadow: '0 1px 4px rgba(0,0,0,0.04)', display: 'flex', flexDirection: 'column', gap: 12, cursor: 'pointer' }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <div style={{ width: 40, height: 40, borderRadius: '50%', background: gc.bg, color: gc.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700, flexShrink: 0 }}>
          {initials}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--foreground)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</div>
          <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 1 }}>{c.contact}</div>
        </div>
        <span style={{ padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: sc.bg, color: sc.color, flexShrink: 0 }}>{sc.label}</span>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <span style={{ padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: gc.bg, color: gc.color }}>{GROUP_LABELS[c.group] ?? c.group}</span>
        <span style={{ fontSize: 12, color: 'var(--muted-foreground)', paddingTop: 2 }}>{c.phone}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <div style={{ background: 'var(--background)', borderRadius: 6, padding: '8px 10px' }}>
          <div style={{ fontSize: 11, color: 'var(--muted-foreground)', textTransform: 'uppercase' }}>Outstanding</div>
          <div style={{ fontSize: 14, fontWeight: 700, color: c.outstanding > 0 ? 'var(--danger)' : 'var(--success)', marginTop: 2 }}>
            {c.outstanding > 0 ? `₹${c.outstanding.toLocaleString('en-IN')}` : '—'}
          </div>
        </div>
        <div style={{ background: 'var(--background)', borderRadius: 6, padding: '8px 10px' }}>
          <div style={{ fontSize: 11, color: 'var(--muted-foreground)', textTransform: 'uppercase' }}>Total Business</div>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--foreground)', marginTop: 2 }}>₹{c.totalBusiness.toLocaleString('en-IN')}</div>
        </div>
      </div>
      <button onClick={e => { e.stopPropagation(); onView(c) }} style={{ padding: '7px 0', borderRadius: 6, border: '1px solid var(--border)', background: 'transparent', color: 'var(--secondary-foreground)', cursor: 'pointer', fontSize: 12.5, fontFamily: 'inherit', fontWeight: 500 }}>
        View Details
      </button>
    </div>
  )
}

function TblBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} style={{ padding: '4px 9px', borderRadius: 5, border: '1px solid var(--border)', background: 'transparent', color: 'var(--secondary-foreground)', cursor: 'pointer', fontSize: 11.5, fontFamily: 'inherit', fontWeight: 500 }}>
      {label}
    </button>
  )
}

const pageBtn = (disabled: boolean): React.CSSProperties => ({
  width: 28, height: 28, borderRadius: 5, border: '1px solid var(--border)', background: '#FFFFFF', color: 'var(--secondary-foreground)', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1, fontSize: 13, fontFamily: 'inherit',
})

const inputSt: React.CSSProperties = {
  height: 34, padding: '0 10px', border: '1px solid var(--border)', borderRadius: 6, outline: 'none', fontSize: 12.5, color: 'var(--foreground)', background: 'var(--background)', fontFamily: 'inherit',
}

const selSt: React.CSSProperties = {
  height: 34, padding: '0 8px', border: '1px solid var(--border)', borderRadius: 6, outline: 'none', fontSize: 12.5, color: 'var(--foreground)', background: 'var(--background)', fontFamily: 'inherit', cursor: 'pointer',
}

const btnSt: React.CSSProperties = {
  height: 34, padding: '0 14px', borderRadius: 6, border: '1px solid var(--border)', background: '#FFFFFF', color: 'var(--secondary-foreground)', cursor: 'pointer', fontSize: 13, fontFamily: 'inherit', fontWeight: 500,
}
