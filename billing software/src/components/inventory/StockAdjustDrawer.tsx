import { useEffect, useState } from 'react'
import {
  getCategoryConfig,
  getStockHealth,
  STOCK_HEALTH_COLOR,
  STOCK_HEALTH_LABEL,
} from '../../constants/inventory'
import type { StockItem } from '../../types/inventory'
import { inventoryService } from '../../services/inventoryService'
import { roundMoney } from '../../domain/calculations'

interface Props {
  item: StockItem
  onClose: () => void
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
  onAdjusted?: () => void | Promise<void>
}

type AdjType = 'add' | 'remove' | 'set'

const REASONS: Record<AdjType, string[]> = {
  add: ['Purchase', 'Sale Return', 'Transfer In', 'Opening Stock Entry', 'Other'],
  remove: ['Sale', 'Damage/Expiry', 'Transfer Out', 'Theft/Loss', 'Sample Used', 'Other'],
  set: ['Physical Count', 'Manual Correction', 'Audit Adjustment', 'Other'],
}

export default function StockAdjustDrawer({ item, onClose, onAction, onAdjusted }: Props) {
  const [adjType, setAdjType] = useState<AdjType>('add')
  const [qty, setQty] = useState('')
  const [reason, setReason] = useState('')
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const cat = getCategoryConfig(item.category)
  const health = getStockHealth(item)
  const hColor = STOCK_HEALTH_COLOR[health]

  const hasQtyInput = qty.trim() !== ''
  const parsedQty = Number(qty)
  const qtyValid = hasQtyInput && Number.isFinite(parsedQty) && (adjType === 'set' ? parsedQty >= 0 : parsedQty > 0)
  const qtyNum = qtyValid ? roundMoney(parsedQty) : 0

  const after =
    adjType === 'add'
      ? roundMoney(item.stock + qtyNum)
      : adjType === 'remove'
        ? roundMoney(Math.max(0, item.stock - qtyNum))
        : qtyNum

  const delta = roundMoney(after - item.stock)
  const deltaAbs = Math.abs(delta)
  const afterHealth = after <= 0 ? 'out' : after < item.minStock ? 'low' : item.maxStock > 0 && after > item.maxStock * 0.9 ? 'excess' : 'ok'
  const afterColor = STOCK_HEALTH_COLOR[afterHealth]

  async function handleConfirm() {
    if (!qtyValid) {
      onAction(adjType === 'set' ? 'Enter a non-negative quantity.' : 'Enter a quantity greater than zero.', 'error')
      return
    }
    if (!reason) {
      onAction('Please select a reason', 'error')
      return
    }

    setLoading(true)
    try {
      await inventoryService.adjustStock(item.id, {
        type: adjType,
        quantity: qtyNum,
        reason,
        reference: notes.trim() || undefined,
      })
      onAction(`Stock adjusted for ${item.name}: ${delta >= 0 ? '+' : ''}${delta} → ${after} ${item.unit}`, 'success')
      onClose()
      await onAdjusted?.()
    } catch (error) {
      onAction(error instanceof Error ? error.message : 'Unable to adjust stock.', 'error')
    } finally {
      setLoading(false)
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    height: 38,
    padding: '0 11px',
    border: '1px solid #E2E8F0',
    borderRadius: 7,
    fontSize: 13.5,
    fontFamily: 'inherit',
    color: '#0F172A',
    background: '#FFFFFF',
    outline: 'none',
    boxSizing: 'border-box',
  }

  const labelStyle: React.CSSProperties = { fontSize: 12.5, fontWeight: 500, color: '#334155', display: 'block', marginBottom: 6 }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 200, display: 'flex', justifyContent: 'flex-end' }} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div role="dialog" aria-modal="true" style={{ width: 500, maxWidth: '96vw', height: '100%', background: '#FFFFFF', display: 'flex', flexDirection: 'column', boxShadow: '-8px 0 32px rgba(0,0,0,0.14)' }}>
        <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid #E2E8F0', background: '#F6F8FA', flexShrink: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <div style={{ width: 44, height: 44, borderRadius: 10, background: cat.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, flexShrink: 0 }}>
                {cat.icon}
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0F172A', lineHeight: 1.3 }}>Adjust Stock</h2>
                <div style={{ fontSize: 12.5, color: '#64748B', marginTop: 2 }}>{item.name}</div>
              </div>
            </div>
            <button aria-label="Close adjust stock drawer" onClick={onClose} style={{ width: 32, height: 32, borderRadius: 8, border: '1px solid #E2E8F0', background: '#FFFFFF', cursor: 'pointer', fontSize: 16, color: '#64748B', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              ×
            </button>
          </div>

          <div style={{ marginTop: 14, display: 'inline-flex', alignItems: 'center', gap: 8, background: `${hColor}15`, border: `1px solid ${hColor}40`, borderRadius: 8, padding: '8px 14px' }}>
            <span style={{ fontSize: 12, color: '#64748B', fontWeight: 500 }}>Current Stock:</span>
            <span style={{ fontSize: 20, fontWeight: 800, color: hColor }}>{item.stock}</span>
            <span style={{ fontSize: 12.5, color: '#64748B' }}>{item.unit}</span>
            <span style={{ fontSize: 11.5, fontWeight: 500, padding: '2px 8px', borderRadius: 20, background: '#FFFFFF', color: hColor, border: `1px solid ${hColor}60` }}>
              {STOCK_HEALTH_LABEL[health]}
            </span>
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div>
              <div style={{ ...labelStyle, marginBottom: 8 }}>Adjustment Type</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                {(['add', 'remove', 'set'] as AdjType[]).map(t => {
                  const config = {
                    add: { label: '+ Add Stock', icon: '⬆', color: '#1D5FA7', bg: '#F1F5F9' },
                    remove: { label: '− Remove Stock', icon: '⬇', color: '#0F2A44', bg: '#F1F5F9' },
                    set: { label: '= Set Exact', icon: '≡', color: '#1D5FA7', bg: '#EEF4FB' },
                  }[t]
                  const isActive = adjType === t
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setAdjType(t)
                        setReason('')
                      }}
                      style={{
                        padding: '10px 8px',
                        border: `2px solid ${isActive ? config.color : '#E2E8F0'}`,
                        borderRadius: 8,
                        background: isActive ? config.bg : '#FFFFFF',
                        color: isActive ? config.color : '#64748B',
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                        fontSize: 12.5,
                        fontWeight: isActive ? 700 : 400,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <span style={{ fontSize: 18 }}>{config.icon}</span>
                      <span>{config.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label style={labelStyle}>
                {adjType === 'add' ? 'Quantity to Add' : adjType === 'remove' ? 'Quantity to Remove' : 'New Stock Quantity'} *
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  type="number"
                  step="any"
                  style={{ ...inputStyle, fontSize: 18, fontWeight: 600, textAlign: 'center', paddingRight: 60 }}
                  placeholder="0"
                  value={qty}
                  onChange={e => setQty(e.target.value)}
                  min={0}
                  autoFocus
                />
                <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 13, color: '#64748B', fontWeight: 500 }}>
                  {item.unit}
                </span>
              </div>
            </div>

            <div>
              <label style={labelStyle}>Reason *</label>
              <select style={{ ...inputStyle, cursor: 'pointer' }} value={reason} onChange={e => setReason(e.target.value)}>
                <option value="">Select reason…</option>
                {REASONS[adjType].map(r => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            <div>
              <label style={labelStyle}>Reference / Notes (optional)</label>
              <textarea style={{ ...inputStyle, height: 80, resize: 'vertical', padding: '8px 11px', lineHeight: 1.5 }} placeholder="e.g. Audit sheet #12, batch note..." value={notes} onChange={e => setNotes(e.target.value)} />
            </div>

            {qtyValid && (
              <div style={{ padding: '16px', borderRadius: 10, border: '1px solid #E2E8F0', background: '#F6F8FA' }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 12 }}>Preview</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, justifyContent: 'center' }}>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 11, color: '#64748B', marginBottom: 4 }}>Current</div>
                    <div style={{ fontSize: 26, fontWeight: 800, color: hColor }}>{item.stock}</div>
                    <div style={{ fontSize: 11, color: '#64748B' }}>{item.unit}</div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: delta > 0 ? '#1D5FA7' : delta < 0 ? '#0F2A44' : '#64748B' }}>
                      {delta > 0 ? `+${deltaAbs}` : delta < 0 ? `-${deltaAbs}` : '±0'}
                    </div>
                    <div style={{ fontSize: 20, color: '#64748B' }}>→</div>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 11, color: '#64748B', marginBottom: 4 }}>After</div>
                    <div style={{ fontSize: 26, fontWeight: 800, color: afterColor }}>{after}</div>
                    <div style={{ fontSize: 11, color: '#64748B' }}>{item.unit}</div>
                  </div>
                </div>
                {afterHealth === 'out' && (
                  <div style={{ marginTop: 12, padding: '8px 12px', background: '#F1F5F9', border: '1px solid #CBD5E1', borderRadius: 7, fontSize: 12.5, color: '#0F2A44' }}>
                    This will result in zero stock (out of stock)
                  </div>
                )}
                {afterHealth === 'low' && (
                  <div style={{ marginTop: 12, padding: '8px 12px', background: '#F6F8FA', border: '1px solid #CBD5E1', borderRadius: 7, fontSize: 12.5, color: '#0F2A44' }}>
                    Stock will be below minimum ({item.minStock} {item.unit})
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div style={{ padding: '16px 24px', borderTop: '1px solid #E2E8F0', display: 'flex', gap: 10, background: '#F6F8FA', flexShrink: 0 }}>
          <button type="button" onClick={onClose} style={{ flex: 1, height: 42, background: '#FFFFFF', color: '#334155', border: '1px solid #E2E8F0', borderRadius: 8, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={loading || !qtyValid}
            style={{
              flex: 2,
              height: 42,
              background: loading ? '#64748B' : '#0F2A44',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: 8,
              fontSize: 14,
              fontWeight: 600,
              cursor: loading || !qtyValid ? 'not-allowed' : 'pointer',
              fontFamily: 'inherit',
              opacity: !qtyValid ? 0.6 : 1,
            }}
          >
            {loading ? 'Saving…' : '✓ Confirm Adjustment'}
          </button>
        </div>
      </div>
    </div>
  )
}
