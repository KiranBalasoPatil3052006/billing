import { useMemo } from 'react'
import { getCategoryConfig } from '../constants/inventory'
import type { StockItem } from '../types/inventory'
import type { NavItem } from '../App'
import { IconAlert, IconArrowRight, IconBox } from './ui/Icons'

interface Props {
  items?: StockItem[]
  onNavigate?: (nav: NavItem) => void
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
}

export default function InventorySummary({ items = [], onNavigate, onAction }: Props) {
  const lowStockCount = useMemo(() => items.filter(i => i.stock < i.minStock).length, [items])
  const visible = items.slice(0, 6)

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
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--primary)' }}>Inventory Summary</div>
          <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 2 }}>
            {lowStockCount > 0 && (
              <span style={{ color: 'var(--primary)', fontWeight: 600 }}>{lowStockCount} low stock · </span>
            )}
            Top items by stock
          </div>
        </div>
        <button
          type="button"
          className="ui-btn ui-btn-ghost"
          onClick={() => (onNavigate ? onNavigate('inventory') : onAction('Opening inventory', 'info'))}
          style={{ height: 32, padding: '0 10px', fontSize: 12.5 }}
        >
          <span>Manage</span>
          <IconArrowRight size={13} />
        </button>
      </div>

      <div>
        {visible.length === 0 ? (
          <div style={{ padding: '32px 20px', textAlign: 'center', color: 'var(--muted-foreground)', fontSize: 13 }}>
            No stock items found. Add products or import your product list.
          </div>
        ) : (
          visible.map((item, idx) => {
            const isLow = item.stock < item.minStock
            const stockVal = item.stock * item.purchaseRate
            const cat = getCategoryConfig(item.category)
            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                className="ui-row"
                onClick={() => (onNavigate ? onNavigate('inventory') : onAction(`Viewing ${item.name}`, 'info'))}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    if (onNavigate) onNavigate('inventory')
                  }
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '11px 20px',
                  cursor: 'pointer',
                  borderBottom: idx < visible.length - 1 ? '1px solid var(--border)' : 'none',
                }}
              >
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 8,
                    flexShrink: 0,
                    background: isLow ? 'var(--primary)' : 'var(--surface-subtle)',
                    color: isLow ? '#FFFFFF' : 'var(--primary)',
                    border: `1px solid ${isLow ? 'var(--primary)' : 'var(--border)'}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {isLow ? <IconAlert size={15} /> : <IconBox size={15} />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--foreground)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {item.name}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted-foreground)', marginTop: 1 }}>{cat.label}</div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }} className="tabular-nums">
                  <div style={{ fontSize: 13, fontWeight: 600, color: isLow ? 'var(--primary)' : 'var(--foreground)' }}>
                    {item.stock} {item.unit}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted-foreground)' }}>₹{stockVal.toLocaleString('en-IN')}</div>
                </div>
                {isLow && (
                  <button
                    type="button"
                    className="ui-btn ui-btn-outline"
                    onClick={e => {
                      e.stopPropagation()
                      if (onNavigate) onNavigate('purchases')
                      else onAction(`Open Purchases to reorder ${item.name}`, 'info')
                    }}
                    style={{ height: 28, padding: '0 10px', fontSize: 11.5, borderColor: 'var(--primary)', color: 'var(--primary)', flexShrink: 0 }}
                  >
                    Order
                  </button>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
