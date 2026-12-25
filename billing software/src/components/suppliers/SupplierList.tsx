import { useState, useMemo, useEffect } from 'react'
import { exportCsv } from '../../persistence/database'
import {
  SUPPLIER_CATEGORY_CONFIG as CATEGORY_CONFIG,
  SUPPLIER_STATUS_CONFIG as STATUS_CONFIG,
} from '../../constants/suppliers'
import type { Supplier, SupplierCategory } from '../../types/suppliers'
import { getInitials } from '../../constants/employees'

const ALL_CATEGORIES: SupplierCategory[] = ['fmcg', 'pharma', 'hardware', 'electronics', 'food', 'other']
const PAGE_SIZE = 15

interface Props {
  suppliers: Supplier[]
  onView: (s: Supplier) => void
  onAdd: () => void
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
}

export default function SupplierList({ suppliers, onView, onAdd, onAction }: Props) {
  const [search, setSearch] = useState('')
  const [filterCategory, setFilterCategory] = useState<SupplierCategory | 'all'>('all')
  const [filterStatus, setFilterStatus] = useState<'active' | 'inactive' | 'blocked' | 'all'>('all')
  const [sortField, setSortField] = useState<'name' | 'outstanding' | 'total' | 'last'>('name')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [hoveredRow, setHoveredRow] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table')
  const [page, setPage] = useState(1)

  const totalOutstanding = suppliers.reduce((s, sup) => s + sup.outstanding, 0)
  const totalPurchases = suppliers.reduce((s, sup) => s + sup.totalPurchases, 0)
  const activeCount = suppliers.filter(s => s.status === 'active').length
  const payableCount = suppliers.filter(s => s.outstanding > 0.009).length

  const filtered = useMemo(() => {
    let list = suppliers
    if (filterCategory !== 'all') list = list.filter(s => s.category === filterCategory)
    if (filterStatus !== 'all') list = list.filter(s => s.status === filterStatus)
    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter(
        s =>
          s.name.toLowerCase().includes(q) ||
          s.contact.toLowerCase().includes(q) ||
          s.phone.includes(q) ||
          s.id.toLowerCase().includes(q)
      )
    }
    return [...list].sort((a, b) => {
      let cmp = 0
      if (sortField === 'name') cmp = a.name.localeCompare(b.name)
      else if (sortField === 'outstanding') cmp = a.outstanding - b.outstanding
      else if (sortField === 'total') cmp = a.totalPurchases - b.totalPurchases
      else cmp = a.lastTransaction.localeCompare(b.lastTransaction)
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [suppliers, search, filterCategory, filterStatus, sortField, sortDir])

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
          { label: 'Total Suppliers', value: suppliers.length.toString(), sub: `${activeCount} active`, color: 'var(--primary)', icon: '' },
          { label: 'Total Purchases', value: `₹${(totalPurchases / 100000).toFixed(2)}L`, sub: 'confirmed orders', color: 'var(--accent)', icon: '' },
          { label: 'Amount Payable', value: `₹${totalOutstanding.toLocaleString('en-IN')}`, sub: `${payableCount} supplier${payableCount === 1 ? '' : 's'}`, color: 'var(--warning)', icon: '' },
          { label: 'Active Vendors', value: activeCount.toString(), sub: `of ${suppliers.length} total`, color: 'var(--success)', icon: '✓' },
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
              onChange={e => { setSearch(e.target.value); setPage(1) }}
              placeholder="Search name, phone, ID..."
              style={{ height: 34, paddingLeft: 12, paddingRight: 10, width: '100%', border: '1px solid var(--border)', borderRadius: 6, outline: 'none', fontSize: 12.5, color: 'var(--foreground)', background: 'var(--background)', fontFamily: 'inherit', boxSizing: 'border-box' }}
            />
          </div>

          <select value={filterCategory} onChange={e => { setFilterCategory(e.target.value as SupplierCategory | 'all'); setPage(1) }} style={selSt}>
            <option value="all">All Categories</option>
            {ALL_CATEGORIES.map(c => (
              <option key={c} value={c}>{CATEGORY_CONFIG[c].label}</option>
            ))}
          </select>

          <select value={filterStatus} onChange={e => { setFilterStatus(e.target.value as 'active' | 'inactive' | 'blocked' | 'all'); setPage(1) }} style={selSt}>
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
                  defaultFilename: 'Supplier-List.csv',
                  headers: ['ID', 'Name', 'Contact', 'Phone', 'City', 'State', 'Category', 'Status', 'Outstanding (₹)'],
                  rows: suppliers.map(s => [s.id, s.name, s.contact, s.phone, s.city, s.state, s.category, s.status, s.outstanding]),
                })
                if (!res.canceled && res.path) onAction(`Supplier list exported to CSV: ${res.path}`, 'success')
              } catch (err) {
                onAction(err instanceof Error ? err.message : 'Supplier export failed.', 'error')
              }
            }}
            style={btnSt}
          >
            Export
          </button>

          <button data-testid="suppliers-add" onClick={onAdd} style={{ ...btnSt, background: 'var(--accent)', color: '#FFFFFF', border: 'none', fontWeight: 600 }}>
            + New Supplier
          </button>
        </div>

        <div style={{ padding: '8px 20px', display: 'flex', gap: 6, alignItems: 'center', borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 11.5, color: 'var(--muted-foreground)', marginRight: 4 }}>Category:</span>
          {(['all', ...ALL_CATEGORIES] as const).map(c => {
            const active = filterCategory === c
            const cfg = c === 'all' ? { bg: '#EEF4FB', color: '#1D5FA7' } : CATEGORY_CONFIG[c]
            const count = c === 'all' ? suppliers.length : suppliers.filter(s => s.category === c).length
            return (
              <button key={c} onClick={() => { setFilterCategory(c); setPage(1) }} style={{ padding: '3px 12px', borderRadius: 20, border: active ? `2px solid ${cfg.color}` : '1px solid var(--border)', background: active ? cfg.bg : '#FFFFFF', color: active ? cfg.color : 'var(--muted-foreground)', fontSize: 12, fontWeight: active ? 600 : 400, cursor: 'pointer', fontFamily: 'inherit' }}>
                {c === 'all' ? 'All' : CATEGORY_CONFIG[c].label} <span style={{ opacity: 0.7 }}>({count})</span>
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
                <col style={{ width: 100 }} />
                <col style={{ width: 90 }} />
                <col style={{ width: 110 }} />
                <col style={{ width: 120 }} />
                <col style={{ width: 95 }} />
                <col style={{ width: 90 }} />
              </colgroup>
              <thead>
                <tr style={{ background: 'var(--background)' }}>
                  <th style={{ padding: '9px 12px', borderBottom: '1px solid var(--border)' }} />
                  {[
                    { label: 'Supplier', field: 'name' as const },
                    { label: 'Phone', field: null },
                    { label: 'Category', field: null },
                    { label: 'Status', field: null },
                    { label: 'Payable', field: 'outstanding' as const },
                    { label: 'Total Purchases', field: 'total' as const },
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
                {paginated.map(s => {
                  const isHov = hoveredRow === s.id
                  const sc = STATUS_CONFIG[s.status] ?? { label: s.status, bg: '#F1F5F9', color: '#475569' }
                  const cc = CATEGORY_CONFIG[s.category] ?? { label: s.category, bg: '#F1F5F9', color: '#475569' }
                  const initials = getInitials(s.name)
                  return (
                    <tr data-testid={`supplier-row-${s.id}`} key={s.id} onMouseEnter={() => setHoveredRow(s.id)} onMouseLeave={() => setHoveredRow(null)} style={{ background: isHov ? '#F1F5F9' : '#FFFFFF', borderBottom: '1px solid var(--border)', transition: 'background 0.1s' }}>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ width: 32, height: 32, borderRadius: '50%', background: cc.bg, color: cc.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700 }}>{initials}</div>
                      </td>
                      <td style={{ padding: '10px 12px', overflow: 'hidden' }}>
                        <div onClick={() => onView(s)} style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent)', cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.name}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--muted-foreground)', marginTop: 1 }}>{s.contact} · {s.id}</div>
                      </td>
                      <td style={{ padding: '10px 12px', fontSize: 12.5, color: 'var(--foreground)', whiteSpace: 'nowrap' }}>{s.phone}</td>
                      <td style={{ padding: '10px 12px' }}>
                        <span style={{ padding: '2px 10px', borderRadius: 20, fontSize: 11.5, fontWeight: 600, background: cc.bg, color: cc.color }}>{cc.label}</span>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <span style={{ padding: '2px 10px', borderRadius: 20, fontSize: 11.5, fontWeight: 600, background: sc.bg, color: sc.color }}>{sc.label}</span>
                      </td>
                      <td style={{ padding: '10px 12px', fontSize: 13, fontWeight: 700, color: s.outstanding > 0 ? 'var(--danger)' : 'var(--success)', whiteSpace: 'nowrap' }}>
                        {s.outstanding > 0 ? `₹${s.outstanding.toLocaleString('en-IN')}` : '—'}
                      </td>
                      <td style={{ padding: '10px 12px', fontSize: 13, fontWeight: 600, color: 'var(--foreground)', whiteSpace: 'nowrap' }}>
                        ₹{s.totalPurchases.toLocaleString('en-IN')}
                      </td>
                      <td style={{ padding: '10px 12px', fontSize: 12, color: 'var(--muted-foreground)', whiteSpace: 'nowrap' }}>{s.lastTransaction}</td>
                      <td style={{ padding: '10px 12px' }}>
                        <TblBtn label="View" onClick={() => onView(s)} />
                      </td>
                    </tr>
                  )
                })}
                {paginated.length === 0 && (
                  <tr>
                    <td colSpan={9} style={{ padding: 40, textAlign: 'center', color: 'var(--muted-foreground)', fontSize: 14 }}>
                      No suppliers found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ padding: 20, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 14 }}>
            {paginated.length === 0 ? (
              <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: 40, color: 'var(--muted-foreground)' }}>No suppliers found</div>
            ) : (
              paginated.map(s => <SupplierCard key={s.id} supplier={s} onView={onView} />)
            )}
          </div>
        )}

        <div style={{ padding: '10px 20px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: 'var(--muted-foreground)', background: 'var(--background)' }}>
          <span>
            {filtered.length === 0
              ? 'Showing 0 suppliers'
              : `Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, filtered.length)} of ${filtered.length} supplier${filtered.length === 1 ? '' : 's'}`}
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

function SupplierCard({ supplier: s, onView }: { supplier: Supplier; onView: (s: Supplier) => void }) {
  const cc = CATEGORY_CONFIG[s.category] ?? { label: s.category, bg: '#F1F5F9', color: '#475569' }
  const sc = STATUS_CONFIG[s.status] ?? { label: s.status, bg: '#F1F5F9', color: '#475569' }
  const initials = getInitials(s.name)
  return (
    <div onClick={() => onView(s)} style={{ background: '#FFFFFF', border: '1px solid var(--border)', borderRadius: 10, padding: '16px', boxShadow: '0 1px 4px rgba(0,0,0,0.04)', display: 'flex', flexDirection: 'column', gap: 12, cursor: 'pointer' }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <div style={{ width: 40, height: 40, borderRadius: '50%', background: cc.bg, color: cc.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700, flexShrink: 0 }}>{initials}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--foreground)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.name}</div>
          <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 1 }}>{s.contact}</div>
        </div>
        <span style={{ padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: sc.bg, color: sc.color, flexShrink: 0 }}>{sc.label}</span>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <span style={{ padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: cc.bg, color: cc.color }}>{cc.label}</span>
        <span style={{ fontSize: 12, color: 'var(--muted-foreground)', paddingTop: 2 }}>{s.phone}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <div style={{ background: 'var(--background)', borderRadius: 6, padding: '8px 10px' }}>
          <div style={{ fontSize: 11, color: 'var(--muted-foreground)', textTransform: 'uppercase' }}>Payable</div>
          <div style={{ fontSize: 14, fontWeight: 700, color: s.outstanding > 0 ? 'var(--danger)' : 'var(--success)', marginTop: 2 }}>
            {s.outstanding > 0 ? `₹${s.outstanding.toLocaleString('en-IN')}` : '—'}
          </div>
        </div>
        <div style={{ background: 'var(--background)', borderRadius: 6, padding: '8px 10px' }}>
          <div style={{ fontSize: 11, color: 'var(--muted-foreground)', textTransform: 'uppercase' }}>Total Purchases</div>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--foreground)', marginTop: 2 }}>₹{s.totalPurchases.toLocaleString('en-IN')}</div>
        </div>
      </div>
      <button onClick={e => { e.stopPropagation(); onView(s) }} style={{ padding: '7px 0', borderRadius: 6, border: '1px solid var(--border)', background: 'transparent', color: 'var(--foreground)', cursor: 'pointer', fontSize: 12.5, fontFamily: 'inherit', fontWeight: 500 }}>
        View Details
      </button>
    </div>
  )
}

function TblBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} style={{ padding: '4px 9px', borderRadius: 5, border: '1px solid var(--border)', background: 'transparent', color: 'var(--foreground)', cursor: 'pointer', fontSize: 11.5, fontFamily: 'inherit', fontWeight: 500 }}>
      {label}
    </button>
  )
}

const pageBtn = (disabled: boolean): React.CSSProperties => ({
  width: 28, height: 28, borderRadius: 5, border: '1px solid var(--border)', background: '#FFFFFF', color: 'var(--foreground)', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1, fontSize: 13, fontFamily: 'inherit',
})
const selSt: React.CSSProperties = { height: 34, padding: '0 8px', border: '1px solid var(--border)', borderRadius: 6, outline: 'none', fontSize: 12.5, color: 'var(--foreground)', background: 'var(--background)', fontFamily: 'inherit', cursor: 'pointer' }
const btnSt: React.CSSProperties = { height: 34, padding: '0 14px', borderRadius: 6, border: '1px solid var(--border)', background: '#FFFFFF', color: 'var(--foreground)', cursor: 'pointer', fontSize: 13, fontFamily: 'inherit', fontWeight: 500 }
