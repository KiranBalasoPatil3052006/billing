import { useState, useMemo, useEffect } from 'react'
import { exportCsv } from '../../persistence/database'
import {
  getCategoryConfig,
  getInventoryStatusConfig,
  INVENTORY_STATUS_CONFIG,
  getStockHealth,
  STOCK_HEALTH_COLOR,
} from '../../constants/inventory'
import type { StockItem, ItemCategory, ItemStatus } from '../../types/inventory'

interface Props {
  items: StockItem[]
  onViewItem: (item: StockItem) => void
  onEditItem: (item: StockItem) => void
  onAdjustItem: (item: StockItem) => void
  onAddItem: () => void
  onImportExcel?: () => void
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
}

type SortKey = 'name' | 'stockValue' | 'stockLevel' | 'lastUpdated'

const PAGE_SIZE = 10

export default function InventoryList({
  items,
  onViewItem,
  onEditItem,
  onAdjustItem,
  onAddItem,
  onImportExcel,
  onAction,
}: Props) {
  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState<ItemCategory | 'all'>('all')
  const [statusFilter, setStatusFilter] = useState<ItemStatus | 'all'>('all')
  const [sortKey, setSortKey] = useState<SortKey>('name')
  const [page, setPage] = useState(1)
  const [hoveredRow, setHoveredRow] = useState<string | null>(null)

  const kpis = useMemo(() => {
    const totalSKUs = items.length
    const totalValue = items.reduce((s, i) => s + i.stock * i.purchaseRate, 0)
    const lowStock = items.filter(i => i.stock > 0 && i.stock < i.minStock).length
    const outOfStock = items.filter(i => i.stock <= 0).length
    return { totalSKUs, totalValue, lowStock, outOfStock }
  }, [items])

  const catCounts = useMemo(() => {
    const map: Record<string, number> = { all: items.length }
    for (const item of items) {
      const key = String(item.category || 'other').toLowerCase()
      map[key] = (map[key] ?? 0) + 1
    }
    return map
  }, [items])

  const availableCategories = useMemo(() => {
    const set = new Set<string>(Object.keys(catCounts).filter(k => k !== 'all'))
    return [...set].sort()
  }, [catCounts])

  const filtered = useMemo(() => {
    let list = [...items]
    const q = search.toLowerCase()
    if (q) {
      list = list.filter(
        i =>
          i.name.toLowerCase().includes(q) ||
          i.sku.toLowerCase().includes(q) ||
          i.brand.toLowerCase().includes(q)
      )
    }
    if (catFilter !== 'all') {
      list = list.filter(i => String(i.category || 'other').toLowerCase() === String(catFilter).toLowerCase())
    }
    if (statusFilter !== 'all') list = list.filter(i => i.status === statusFilter)

    list.sort((a, b) => {
      switch (sortKey) {
        case 'stockValue':
          return b.stock * b.purchaseRate - a.stock * a.purchaseRate
        case 'stockLevel':
          return b.stock - a.stock
        case 'lastUpdated':
          return b.lastUpdated.localeCompare(a.lastUpdated)
        default:
          return a.name.localeCompare(b.name)
      }
    })
    return list
  }, [items, search, catFilter, statusFilter, sortKey])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  function handleSearch(val: string) {
    setSearch(val)
    setPage(1)
  }
  function handleCat(cat: ItemCategory | 'all') {
    setCatFilter(cat)
    setPage(1)
  }

  const card: React.CSSProperties = {
    background: '#FFFFFF',
    border: '1px solid #E2E8F0',
    borderRadius: 10,
    padding: '18px 20px',
  }

  const inputStyle: React.CSSProperties = {
    height: 36,
    padding: '0 10px',
    border: '1px solid #E2E8F0',
    borderRadius: 7,
    fontSize: 13,
    fontFamily: 'inherit',
    background: '#FFFFFF',
    color: '#0F172A',
    outline: 'none',
  }

  const btnPrimary: React.CSSProperties = {
    height: 36,
    padding: '0 16px',
    background: '#0F2A44',
    color: '#FFFFFF',
    border: 'none',
    borderRadius: 7,
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontFamily: 'inherit',
    whiteSpace: 'nowrap',
  }

  const btnGhost: React.CSSProperties = {
    height: 36,
    padding: '0 14px',
    background: '#FFFFFF',
    color: '#334155',
    border: '1px solid #E2E8F0',
    borderRadius: 7,
    fontSize: 13,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontFamily: 'inherit',
  }

  const thStyle: React.CSSProperties = {
    padding: '10px 12px',
    textAlign: 'left',
    fontSize: 11.5,
    fontWeight: 600,
    color: '#64748B',
    background: '#F6F8FA',
    borderBottom: '1px solid #E2E8F0',
    whiteSpace: 'nowrap',
    letterSpacing: '0.03em',
    textTransform: 'uppercase',
  }

  return (
    <div data-testid="inventory-list" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: '#0F172A' }}>Inventory</h1>
          <p style={{ margin: '2px 0 0', fontSize: 13, color: '#64748B' }}>
            Manage stock, rates and item details for your store
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            style={btnGhost}
            onClick={async () => {
              try {
                const res = await exportCsv({
                  defaultFilename: 'Stock-Report.csv',
                  headers: ['ID', 'Name', 'SKU', 'Brand', 'Category', 'Unit', 'Stock', 'Purchase Rate', 'Selling Rate', 'MRP', 'Status'],
                  rows: items.map(i => [i.id, i.name, i.sku, i.brand, i.category, i.unit, i.stock, i.purchaseRate, i.sellingRate, i.mrp, i.status]),
                })
                if (!res.canceled && res.path) onAction(`Stock report exported to CSV: ${res.path}`, 'success')
              } catch (err) {
                onAction(err instanceof Error ? err.message : 'Stock export failed.', 'error')
              }
            }}
          >
            <span style={{ fontSize: 14 }}>⬇</span> Export
          </button>
          {onImportExcel && (
            <button data-testid="inventory-import-excel" style={btnGhost} onClick={onImportExcel}>
              <span style={{ fontSize: 14 }}></span> Import Excel
            </button>
          )}
          <button data-testid="inventory-add" style={btnPrimary} onClick={onAddItem}>
            <span style={{ fontSize: 16, lineHeight: 1 }}>+</span> Add Item
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
        <KpiCard label="Total SKUs" value={kpis.totalSKUs.toString()} icon="" iconBg="#EEF4FB" />
        <KpiCard label="Stock Value" value={`₹${kpis.totalValue.toLocaleString('en-IN')}`} icon="" iconBg="#F1F5F9" />
        <KpiCard label="Low Stock" value={kpis.lowStock.toString()} icon="" iconBg="#F6F8FA" valueColor="#1D5FA7" note="items below minimum" />
        <KpiCard label="Out of Stock" value={kpis.outOfStock.toString()} icon="" iconBg="#F1F5F9" valueColor="#0F2A44" note="needs immediate restock" />
      </div>

      <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '14px 16px', borderBottom: '1px solid #E2E8F0', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 180 }}>
            <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 14, color: '#64748B', pointerEvents: 'none' }}></span>
            <input
              style={{ ...inputStyle, paddingLeft: 12, width: '100%' }}
              placeholder="Search by name, SKU, brand..."
              value={search}
              onChange={e => handleSearch(e.target.value)}
            />
          </div>

          <select
            style={{ ...inputStyle, paddingRight: 8, cursor: 'pointer' }}
            value={catFilter}
            onChange={e => {
              setCatFilter(e.target.value as ItemCategory | 'all')
              setPage(1)
            }}
          >
            <option value="all">All Categories</option>
            {availableCategories.map(k => (
              <option key={k} value={k}>{getCategoryConfig(k).label}</option>
            ))}
          </select>

          <select
            style={{ ...inputStyle, paddingRight: 8, cursor: 'pointer' }}
            value={statusFilter}
            onChange={e => {
              setStatusFilter(e.target.value as ItemStatus | 'all')
              setPage(1)
            }}
          >
            <option value="all">All Statuses</option>
            {Object.keys(INVENTORY_STATUS_CONFIG).map(k => (
              <option key={k} value={k}>{INVENTORY_STATUS_CONFIG[k].label}</option>
            ))}
          </select>

          <select style={{ ...inputStyle, paddingRight: 8, cursor: 'pointer' }} value={sortKey} onChange={e => setSortKey(e.target.value as SortKey)}>
            <option value="name">Sort: Name</option>
            <option value="stockValue">Sort: Stock Value</option>
            <option value="stockLevel">Sort: Stock Level</option>
            <option value="lastUpdated">Sort: Last Updated</option>
          </select>
        </div>

        <div style={{ padding: '10px 16px', borderBottom: '1px solid #E2E8F0', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Chip label={`All (${catCounts.all ?? 0})`} active={catFilter === 'all'} onClick={() => handleCat('all')} />
          {availableCategories.map(k => {
            const cfg = getCategoryConfig(k)
            return (
              <Chip
                key={k}
                label={`${cfg.icon} ${cfg.label} (${catCounts[k] ?? 0})`}
                active={String(catFilter).toLowerCase() === k}
                onClick={() => handleCat(k)}
                activeBg={cfg.bg}
                activeColor={cfg.color}
              />
            )
          })}
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'auto' }}>
            <thead>
              <tr>
                <th style={{ ...thStyle, width: 36, textAlign: 'center' }}>#</th>
                <th style={{ ...thStyle, minWidth: 200 }}>Item / Brand</th>
                <th style={thStyle}>SKU</th>
                <th style={thStyle}>Category</th>
                <th style={thStyle}>Unit</th>
                <th style={{ ...thStyle, minWidth: 130 }}>Stock</th>
                <th style={thStyle}>Min / Max</th>
                <th style={{ ...thStyle, minWidth: 180 }}>Purchase · Sale · MRP</th>
                <th style={{ ...thStyle, textAlign: 'center' }}>GST</th>
                <th style={thStyle}>Status</th>
                <th style={{ ...thStyle, textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.length === 0 && (
                <tr>
                  <td colSpan={11} style={{ padding: '48px', textAlign: 'center', color: '#64748B', fontSize: 14 }}>
                    No items match your search.
                  </td>
                </tr>
              )}
              {pageItems.map((item, idx) => {
                const health = getStockHealth(item)
                const isLow = health === 'low' || health === 'out'
                const isHovered = hoveredRow === item.id
                const stockPct = item.maxStock > 0 ? Math.min(100, Math.max(0, (item.stock / item.maxStock) * 100)) : 0
                const stockColor = STOCK_HEALTH_COLOR[health]
                const cat = getCategoryConfig(item.category)
                const st = getInventoryStatusConfig(item.status)
                const globalIdx = (page - 1) * PAGE_SIZE + idx + 1

                return (
                  <tr
                    key={item.id}
                    onMouseEnter={() => setHoveredRow(item.id)}
                    onMouseLeave={() => setHoveredRow(null)}
                    style={{
                      background: isHovered ? '#EEF4FB' : isLow ? 'rgba(245,158,11,0.04)' : '#FFFFFF',
                      borderBottom: '1px solid #F1F5F9',
                      borderLeft: isLow ? `3px solid ${stockColor}` : '3px solid transparent',
                      transition: 'background 0.1s',
                    }}
                  >
                    <td style={{ padding: '11px 8px 11px 12px', textAlign: 'center', fontSize: 12, color: '#64748B', width: 36 }}>
                      {globalIdx}
                    </td>

                    <td style={{ padding: '11px 12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 36, height: 36, borderRadius: 8, background: cat.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0 }}>
                          {cat.icon}
                        </div>
                        <div>
                          <button
                            data-testid={`inventory-item-${item.id}`}
                            onClick={() => onViewItem(item)}
                            style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#0F172A', fontFamily: 'inherit', textAlign: 'left', lineHeight: 1.3 }}
                          >
                            {item.name}
                          </button>
                          <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 1 }}>{item.brand}</div>
                        </div>
                      </div>
                    </td>

                    <td style={{ padding: '11px 12px', fontSize: 12, color: '#64748B', fontFamily: 'monospace', whiteSpace: 'nowrap' }}>{item.sku}</td>

                    <td style={{ padding: '11px 12px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', borderRadius: 20, background: cat.bg, color: cat.color, fontSize: 11.5, fontWeight: 500, whiteSpace: 'nowrap' }}>
                        {cat.icon} {cat.label}
                      </span>
                    </td>

                    <td style={{ padding: '11px 12px', fontSize: 12.5, color: '#334155' }}>{item.unit}</td>

                    <td style={{ padding: '11px 12px', minWidth: 130 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 13, fontWeight: 700, color: stockColor, minWidth: 32, textAlign: 'right' }}>{item.stock}</span>
                        <div style={{ flex: 1, minWidth: 60 }}>
                          <div style={{ height: 5, borderRadius: 3, background: '#E2E8F0', overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${stockPct}%`, background: stockColor, borderRadius: 3, transition: 'width 0.3s' }} />
                          </div>
                          <div style={{ fontSize: 11, color: '#64748B', marginTop: 2, textAlign: 'right' }}>
                            {health === 'out' ? 'Out of stock' : health === 'low' ? 'Low stock' : `${Math.round(stockPct)}%`}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td style={{ padding: '11px 12px', fontSize: 12, color: '#64748B', whiteSpace: 'nowrap' }}>
                      {item.minStock} / {item.maxStock}
                    </td>

                    <td style={{ padding: '11px 12px', minWidth: 180 }}>
                      <div style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: 12 }}>
                        <span style={{ color: '#334155' }}>₹{item.purchaseRate}</span>
                        <span style={{ color: '#CBD5E1' }}>·</span>
                        <span style={{ color: '#0F2A44', fontWeight: 600 }}>₹{item.sellingRate}</span>
                        <span style={{ color: '#CBD5E1' }}>·</span>
                        <span style={{ color: '#64748B', textDecoration: 'line-through', fontSize: 11 }}>₹{item.mrp}</span>
                      </div>
                    </td>

                    <td style={{ padding: '11px 12px', textAlign: 'center' }}>
                      <span style={{ fontSize: 11.5, fontWeight: 600, background: '#F1F5F9', color: '#0F2A44', padding: '2px 7px', borderRadius: 20 }}>
                        {item.gstPct}%
                      </span>
                    </td>

                    <td style={{ padding: '11px 12px' }}>
                      <span style={{ display: 'inline-block', padding: '3px 9px', borderRadius: 20, background: st.bg, color: st.color, fontSize: 11.5, fontWeight: 500 }}>
                        {st.label}
                      </span>
                    </td>

                    <td style={{ padding: '11px 12px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', gap: 4, justifyContent: 'center' }}>
                        <ActionBtn label="View" icon="" onClick={() => onViewItem(item)} color="#1D5FA7" />
                        <ActionBtn label="Adj" icon="±" onClick={() => onAdjustItem(item)} color="#1D5FA7" />
                        <ActionBtn label="Edit" icon="" onClick={() => onEditItem(item)} color="#64748B" />
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div style={{ padding: '12px 16px', borderTop: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#F6F8FA' }}>
          <span style={{ fontSize: 13, color: '#64748B' }}>
            {filtered.length === 0
              ? 'Showing 0 items'
              : `Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, filtered.length)} of ${filtered.length} items`}
          </span>
          {totalPages > 1 && (
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                style={{ height: 30, width: 30, border: '1px solid #E2E8F0', borderRadius: 6, background: '#FFFFFF', cursor: page === 1 ? 'default' : 'pointer', opacity: page === 1 ? 0.4 : 1, fontSize: 14, color: '#334155', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                ‹
              </button>
              <span style={{ fontSize: 12.5, fontWeight: 600, color: '#334155', padding: '0 6px' }}>
                Page {page} of {totalPages}
              </span>
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                style={{ height: 30, width: 30, border: '1px solid #E2E8F0', borderRadius: 6, background: '#FFFFFF', cursor: page === totalPages ? 'default' : 'pointer', opacity: page === totalPages ? 0.4 : 1, fontSize: 14, color: '#334155', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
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

function KpiCard({ label, value, icon, iconBg, valueColor, note }: { label: string; value: string; icon: string; iconBg: string; valueColor?: string; note?: string }) {
  return (
    <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '16px 20px', display: 'flex', alignItems: 'flex-start', gap: 14 }}>
      <div style={{ width: 44, height: 44, borderRadius: 10, background: iconBg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>
        {icon}
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 12, color: '#64748B', fontWeight: 500, marginBottom: 3 }}>{label}</div>
        <div style={{ fontSize: 22, fontWeight: 700, color: valueColor ?? '#0F172A', lineHeight: 1.2 }}>{value}</div>
        {note && <div style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>{note}</div>}
      </div>
    </div>
  )
}

function Chip({ label, active, onClick, activeBg, activeColor }: { label: string; active: boolean; onClick: () => void; activeBg?: string; activeColor?: string }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '4px 12px',
        borderRadius: 20,
        border: '1px solid',
        borderColor: active ? (activeColor ?? '#0F2A44') : '#E2E8F0',
        background: active ? (activeBg ?? '#EEF4FB') : '#FFFFFF',
        color: active ? (activeColor ?? '#0F2A44') : '#64748B',
        fontSize: 12.5,
        fontWeight: active ? 600 : 400,
        cursor: 'pointer',
        fontFamily: 'inherit',
        whiteSpace: 'nowrap',
        transition: 'all 0.12s',
      }}
    >
      {label}
    </button>
  )
}

function ActionBtn({ label, icon, onClick, color }: { label: string; icon: string; onClick: () => void; color: string }) {
  const [hov, setHov] = useState(false)
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      title={label}
      aria-label={label}
      style={{
        width: 28,
        height: 28,
        border: '1px solid',
        borderColor: hov ? color : '#E2E8F0',
        borderRadius: 6,
        background: hov ? color : '#FFFFFF',
        color: hov ? '#FFFFFF' : color,
        cursor: 'pointer',
        fontSize: 13,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transition: 'all 0.12s',
        fontFamily: 'inherit',
      }}
    >
      {icon}
    </button>
  )
}
