import { useEffect, useState } from 'react'
import {
  getCategoryConfig,
  getInventoryStatusConfig,
  getStockHealth,
  STOCK_HEALTH_COLOR,
} from '../../constants/inventory'
import type { StockItem } from '../../types/inventory'
import type { StockMovementRecord } from '../../domain/types'
import { inventoryService } from '../../services/inventoryService'

interface Props {
  item: StockItem
  onClose: () => void
  onAdjust: (item: StockItem) => void
  onEdit?: (item: StockItem) => void
  onUpdated?: (item: StockItem) => void | Promise<void>
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
}

type Tab = 'details' | 'pricing' | 'history' | 'reorder'

export default function ItemDetailDrawer({ item, onClose, onAdjust, onEdit, onUpdated, onAction }: Props) {
  const [tab, setTab] = useState<Tab>('details')
  const [movements, setMovements] = useState<StockMovementRecord[]>([])
  const [minStock, setMinStock] = useState(String(item.minStock))
  const [maxStock, setMaxStock] = useState(String(item.maxStock))
  const [savingReorder, setSavingReorder] = useState(false)

  useEffect(() => {
    inventoryService.listStockMovements(item.id).then(setMovements).catch(() => {})
    setMinStock(String(item.minStock))
    setMaxStock(String(item.maxStock))
  }, [item.id, item.minStock, item.maxStock])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const health = getStockHealth(item)
  const stockColor = STOCK_HEALTH_COLOR[health]
  const cat = getCategoryConfig(item.category)
  const st = getInventoryStatusConfig(item.status)
  const stockPct = item.maxStock > 0 ? Math.min(100, Math.max(0, (item.stock / item.maxStock) * 100)) : 0
  const marginPct = item.sellingRate > 0 ? (((item.sellingRate - item.purchaseRate) / item.sellingRate) * 100).toFixed(1) : '0'
  const gstMult = 1 + item.gstPct / 100
  const reorderQty = Math.max(0, item.maxStock - item.stock)

  const handleSaveThresholds = async () => {
    const minV = Number(minStock)
    const maxV = Number(maxStock)
    if (!Number.isFinite(minV) || minV < 0 || !Number.isFinite(maxV) || maxV < 0) {
      onAction('Reorder levels must be valid non-negative numbers.', 'error')
      return
    }
    setSavingReorder(true)
    try {
      const updated = await inventoryService.updateProduct(item.id, { minStock: minV, maxStock: maxV })
      await onUpdated?.(updated)
      onAction('Reorder thresholds saved.', 'success')
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Unable to save reorder thresholds.', 'error')
    } finally {
      setSavingReorder(false)
    }
  }

  const tabBtn = (t: Tab): React.CSSProperties => ({
    flex: 1,
    padding: '10px 4px',
    border: 'none',
    borderBottom: `2px solid ${tab === t ? '#0F2A44' : 'transparent'}`,
    background: 'transparent',
    color: tab === t ? '#0F2A44' : '#64748B',
    fontWeight: tab === t ? 600 : 400,
    fontSize: 13,
    cursor: 'pointer',
    fontFamily: 'inherit',
  })

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 200, display: 'flex', justifyContent: 'flex-end' }} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div role="dialog" aria-modal="true" style={{ width: 640, maxWidth: '96vw', height: '100%', background: '#FFFFFF', display: 'flex', flexDirection: 'column', boxShadow: '-8px 0 32px rgba(0,0,0,0.14)', overflow: 'hidden' }}>
        <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid #E2E8F0', background: '#F6F8FA' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', minWidth: 0 }}>
              <div style={{ width: 52, height: 52, borderRadius: 12, background: cat.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, flexShrink: 0 }}>
                {cat.icon}
              </div>
              <div style={{ minWidth: 0 }}>
                <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0F172A', lineHeight: 1.3 }}>{item.name}</h2>
                <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ padding: '2px 8px', borderRadius: 20, background: cat.bg, color: cat.color, fontSize: 11.5, fontWeight: 500 }}>
                    {cat.icon} {cat.label}
                  </span>
                  <span style={{ padding: '2px 8px', borderRadius: 20, background: st.bg, color: st.color, fontSize: 11.5, fontWeight: 500 }}>
                    {st.label}
                  </span>
                  <span style={{ fontSize: 11.5, color: '#64748B', fontFamily: 'monospace' }}>{item.sku}</span>
                </div>
              </div>
            </div>
            <button aria-label="Close item detail" onClick={onClose} style={{ width: 32, height: 32, borderRadius: 8, border: '1px solid #E2E8F0', background: '#FFFFFF', cursor: 'pointer', fontSize: 16, color: '#64748B', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              ×
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button onClick={() => onAdjust(item)} style={{ height: 34, padding: '0 14px', background: '#1D5FA7', color: '#FFFFFF', border: 'none', borderRadius: 7, fontSize: 12.5, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontFamily: 'inherit' }}>
              ⇅ Adjust Stock
            </button>
            {onEdit && (
              <button onClick={() => onEdit(item)} style={{ height: 34, padding: '0 14px', background: '#FFFFFF', color: '#334155', border: '1px solid #E2E8F0', borderRadius: 7, fontSize: 12.5, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontFamily: 'inherit' }}>
                Edit Item
              </button>
            )}
            <button onClick={() => window.print()} style={{ height: 34, padding: '0 14px', background: '#FFFFFF', color: '#334155', border: '1px solid #E2E8F0', borderRadius: 7, fontSize: 12.5, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontFamily: 'inherit' }}>
              Print
            </button>
          </div>
        </div>

        <div style={{ margin: '16px 24px 0', padding: '16px 18px', borderRadius: 10, border: `1px solid ${stockColor}40`, background: `${stockColor}0D` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Current Stock</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: stockColor, lineHeight: 1.1, marginTop: 2 }}>
                {item.stock} <span style={{ fontSize: 14, fontWeight: 500, color: '#64748B' }}>{item.unit}</span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 20 }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 11, color: '#64748B', marginBottom: 2 }}>Min Stock</div>
                <div style={{ fontSize: 17, fontWeight: 700, color: '#0F2A44' }}>{item.minStock}</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 11, color: '#64748B', marginBottom: 2 }}>Max Stock</div>
                <div style={{ fontSize: 17, fontWeight: 700, color: '#1D5FA7' }}>{item.maxStock}</div>
              </div>
            </div>
          </div>
          <div style={{ height: 8, borderRadius: 4, background: '#E2E8F0', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${stockPct}%`, background: stockColor, borderRadius: 4, transition: 'width 0.4s' }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontSize: 11, color: '#64748B' }}>
            <span>0</span>
            <span style={{ color: stockColor, fontWeight: 600 }}>
              {health === 'out' ? 'Out of Stock' : health === 'low' ? 'Below Minimum' : health === 'ok' ? 'Healthy Stock' : 'Overstocked'}
            </span>
            <span>{item.maxStock}</span>
          </div>
        </div>

        <div style={{ display: 'flex', borderBottom: '1px solid #E2E8F0', margin: '16px 24px 0' }}>
          {(['details', 'pricing', 'history', 'reorder'] as Tab[]).map(t => (
            <button key={t} onClick={() => setTab(t)} style={tabBtn(t)}>
              {t === 'details' ? 'Details' : t === 'pricing' ? ' Pricing' : t === 'history' ? ` History (${movements.length})` : 'Reorder'}
            </button>
          ))}
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
          {tab === 'details' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <SectionCard title="Item Information">
                <DetailsGrid>
                  <DetailRow label="Brand" value={item.brand} />
                  <DetailRow label="Unit" value={item.unit} />
                  <DetailRow label="SKU Code" value={item.sku} mono />
                  <DetailRow label="GST Rate" value={`${item.gstPct}%`} />
                  <DetailRow label="Category" value={cat.label} />
                  <DetailRow label="Status" value={st.label} />
                </DetailsGrid>
              </SectionCard>
              <SectionCard title="Storage & Supplier">
                <DetailsGrid>
                  <DetailRow label="Storage Location" value={item.location} />
                  <DetailRow label="Supplier" value={item.supplier} />
                  <DetailRow label="Last Updated" value={item.lastUpdated} />
                  <DetailRow label="Item ID" value={item.id} mono />
                </DetailsGrid>
              </SectionCard>
              {item.description && (
                <SectionCard title="Description">
                  <p style={{ margin: 0, fontSize: 13.5, color: '#334155', lineHeight: 1.65 }}>{item.description}</p>
                </SectionCard>
              )}
            </div>
          )}

          {tab === 'pricing' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                <PriceCard label="Purchase Rate" value={item.purchaseRate} color="#0F2A44" sub="Excl. GST" />
                <PriceCard label="Selling Rate" value={item.sellingRate} color="#1D5FA7" sub="Excl. GST" />
                <PriceCard label="MRP" value={item.mrp} color="#64748B" sub="Printed on pack" />
              </div>
              <SectionCard title="Margin Analysis">
                <DetailsGrid>
                  <DetailRow label="Purchase Rate" value={`₹${item.purchaseRate}`} />
                  <DetailRow label="Selling Rate" value={`₹${item.sellingRate}`} />
                  <DetailRow label="Gross Profit" value={`₹${(item.sellingRate - item.purchaseRate).toFixed(2)}`} highlight />
                  <DetailRow label="Gross Margin %" value={`${marginPct}%`} highlight />
                </DetailsGrid>
              </SectionCard>
              <SectionCard title={`GST Breakdown @ ${item.gstPct}%`}>
                <DetailsGrid>
                  <DetailRow label="Purchase (Excl. GST)" value={`₹${item.purchaseRate}`} />
                  <DetailRow label="Purchase (Incl. GST)" value={`₹${(item.purchaseRate * gstMult).toFixed(2)}`} />
                  <DetailRow label="Selling (Excl. GST)" value={`₹${item.sellingRate}`} />
                  <DetailRow label="Selling (Incl. GST)" value={`₹${(item.sellingRate * gstMult).toFixed(2)}`} />
                </DetailsGrid>
              </SectionCard>
            </div>
          )}

          {tab === 'history' && (
            <div>
              <div style={{ border: '1px solid #E2E8F0', borderRadius: 8, overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      {['Date', 'Type', 'Delta', 'Reference', 'Reason'].map(h => (
                        <th key={h} style={{ padding: '9px 12px', textAlign: 'left', fontSize: 11, fontWeight: 600, color: '#64748B', background: '#F6F8FA', borderBottom: '1px solid #E2E8F0', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {movements.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ padding: '28px', textAlign: 'center', fontSize: 13, color: '#64748B' }}>
                          No stock movements recorded yet.
                        </td>
                      </tr>
                    ) : (
                      movements.map((m, i) => {
                        const isPos = m.quantity >= 0
                        return (
                          <tr key={m.id} style={{ borderBottom: i < movements.length - 1 ? '1px solid #F1F5F9' : 'none' }}>
                            <td style={{ padding: '9px 12px', fontSize: 12, color: '#334155', whiteSpace: 'nowrap' }}>
                              {m.date.slice(0, 10)}
                            </td>
                            <td style={{ padding: '9px 12px', fontSize: 12, textTransform: 'capitalize' }}>{m.type}</td>
                            <td style={{ padding: '9px 12px', fontSize: 12.5, fontWeight: 700, color: isPos ? '#0F2A44' : '#0F2A44' }}>
                              {isPos ? `+${m.quantity}` : m.quantity} {item.unit}
                            </td>
                            <td style={{ padding: '9px 12px', fontSize: 12, color: '#64748B', fontFamily: 'monospace' }}>{m.reference || '—'}</td>
                            <td style={{ padding: '9px 12px', fontSize: 12, color: '#64748B' }}>{m.reason || '—'}</td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'reorder' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <SectionCard title="Reorder Thresholds">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div>
                    <label style={{ fontSize: 12.5, color: '#334155', fontWeight: 500, display: 'block', marginBottom: 5 }}>Minimum Stock Level</label>
                    <input type="number" min="0" step="any" value={minStock} onChange={e => setMinStock(e.target.value)} style={{ width: '100%', height: 36, padding: '0 10px', border: '1px solid #E2E8F0', borderRadius: 7, fontSize: 13 }} />
                  </div>
                  <div>
                    <label style={{ fontSize: 12.5, color: '#334155', fontWeight: 500, display: 'block', marginBottom: 5 }}>Maximum Stock Level</label>
                    <input type="number" min="0" step="any" value={maxStock} onChange={e => setMaxStock(e.target.value)} style={{ width: '100%', height: 36, padding: '0 10px', border: '1px solid #E2E8F0', borderRadius: 7, fontSize: 13 }} />
                  </div>
                  <button
                    disabled={savingReorder}
                    onClick={() => void handleSaveThresholds()}
                    style={{ height: 38, background: '#0F2A44', color: '#FFFFFF', border: 'none', borderRadius: 7, fontSize: 13, fontWeight: 600, cursor: savingReorder ? 'not-allowed' : 'pointer' }}
                  >
                    {savingReorder ? 'Saving…' : 'Save Thresholds'}
                  </button>
                </div>
              </SectionCard>

              <SectionCard title="Reorder Suggestion">
                <div style={{ padding: '14px 16px', background: '#EEF4FB', borderRadius: 8, border: '1px solid #BDD4EE', marginBottom: 14 }}>
                  <div style={{ fontSize: 12.5, color: '#1D5FA7', fontWeight: 500 }}>Suggested Reorder Quantity</div>
                  <div style={{ fontSize: 28, fontWeight: 800, color: '#1D5FA7', marginTop: 4 }}>
                    {reorderQty} <span style={{ fontSize: 14, fontWeight: 500 }}>{item.unit}</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: '#1D5FA7', marginTop: 4 }}>
                    Current: {item.stock} → target maximum ({item.maxStock})
                  </div>
                </div>
                <DetailsGrid>
                  <DetailRow label="Supplier" value={item.supplier} />
                  <DetailRow label="Est. Purchase Value" value={`₹${(reorderQty * item.purchaseRate).toLocaleString('en-IN')}`} highlight />
                </DetailsGrid>
              </SectionCard>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
      <div style={{ padding: '10px 16px', background: '#F6F8FA', borderBottom: '1px solid #E2E8F0', fontSize: 12.5, fontWeight: 600, color: '#334155' }}>{title}</div>
      <div style={{ padding: '14px 16px' }}>{children}</div>
    </div>
  )
}

function DetailsGrid({ children }: { children: React.ReactNode }) {
  return <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 24px' }}>{children}</div>
}

function DetailRow({ label, value, mono, highlight }: { label: string; value: string | number; mono?: boolean; highlight?: boolean }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <div style={{ fontSize: 11, color: '#64748B', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</div>
      <div style={{ fontSize: 13.5, fontWeight: highlight ? 700 : 500, color: highlight ? '#0F2A44' : '#0F172A', fontFamily: mono ? 'monospace' : 'inherit' }}>{value}</div>
    </div>
  )
}

function PriceCard({ label, value, color, sub }: { label: string; value: number; color: string; sub: string }) {
  return (
    <div style={{ padding: '16px', borderRadius: 10, border: '1px solid #E2E8F0', background: '#F6F8FA', textAlign: 'center' }}>
      <div style={{ fontSize: 11.5, color: '#64748B', marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 800, color }}>₹{value.toLocaleString('en-IN')}</div>
      <div style={{ fontSize: 11, color: '#64748B', marginTop: 4 }}>{sub}</div>
    </div>
  )
}
