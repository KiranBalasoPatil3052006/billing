import { useEffect, useRef, useState } from 'react'
import { supplierService } from '../../services/supplierService'
import { calculateInvoiceTotals, roundMoney } from '../../domain/calculations'
import type { CalculableLine, PaymentMode, PurchaseLineInput } from '../../domain/types'
import { localDateISO, required } from '../../shared/validation'
import { purchaseService } from '../../services/purchaseService'
import { inventoryService } from '../../services/inventoryService'
import { settingsService } from '../../services/settingsService'
import type { StockItem } from '../../types/inventory'

interface LineItem extends PurchaseLineInput {
  productId?: string
}

interface Props {
  onClose: () => void
  onSave: (msg: string, type?: 'success' | 'error') => void
}

const GST_RATES = ['0', '5', '12', '18', '28']
const UNITS = ['pcs', 'length', 'feet', 'meter', 'kg', 'bundle', 'set', 'box', 'pack', 'roll', 'sheet', 'ltr', 'strips', 'bags', 'bottles', 'tins', 'metres', 'units']
const PAYMENT_MODES = ['Cash', 'UPI', 'NEFT', 'RTGS', 'Cheque', 'Credit']

const newLine = (): LineItem => ({
  id: crypto.randomUUID(),
  productId: undefined,
  name: '',
  qty: '1',
  unit: 'pcs',
  rate: '',
  gstPct: String(settingsService.getTax().defaultRate ?? 18),
})

export default function NewPurchaseDrawer({ onClose, onSave }: Props) {
  const [supplier, setSupplier] = useState('')
  const [billNo, setBillNo] = useState('')
  const [date, setDate] = useState(() => localDateISO())
  const [expectedDate, setExpectedDate] = useState('')
  const [paymentMode, setPaymentMode] = useState('NEFT')
  const [notes, setNotes] = useState('')
  const [items, setItems] = useState<LineItem[]>([newLine()])
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [activeProductRow, setActiveProductRow] = useState<string | null>(null)
  const [discount, setDiscount] = useState('0')
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const [supplierSuggestions, setSupplierSuggestions] = useState<{ name: string }[]>([])
  const [productSuggestions, setProductSuggestions] = useState<StockItem[]>([])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const suggestions =
    supplier.length > 0
      ? supplierSuggestions
          .filter(s => s.name.toLowerCase().includes(supplier.toLowerCase()))
          .slice(0, 6)
          .map(s => s.name)
      : []

  const updateItem = (rowId: string, field: keyof LineItem, value: string) => {
    setItems(prev => prev.map(it => (it.id === rowId ? { ...it, [field]: value } : it)))
  }

  const selectProductForRow = (rowId: string, product: StockItem) => {
    // Single atomic state update keeps row ID intact while filling productId, name, rate, gstPct, unit
    setItems(prev =>
      prev.map(it =>
        it.id === rowId
          ? {
              ...it,
              productId: product.id,
              name: product.name,
              rate: String(product.purchaseRate),
              gstPct: String(product.gstPct),
              unit: product.unit,
            }
          : it
      )
    )
    setProductSuggestions([])
    setActiveProductRow(null)
  }

  const removeItem = (id: string) => setItems(prev => prev.filter(it => it.id !== id))
  const addItem = () => setItems(prev => [...prev, newLine()])

  const calculationLines: CalculableLine[] = items.map(it => ({
    quantity: Math.max(0, parseFloat(it.qty) || 0),
    rate: Math.max(0, parseFloat(it.rate) || 0),
    taxRate: Math.min(100, Math.max(0, parseFloat(it.gstPct) || 0)),
  }))
  const totals = calculateInvoiceTotals(calculationLines, Math.max(0, parseFloat(discount) || 0))
  const { subtotal, taxTotal: gstTotal, total } = totals

  const handleSave = async (asDraft = false) => {
    if (savingRef.current) return
    if (required(supplier, 'Supplier is required')) return onSave('Supplier is required', 'error')
    if (items.length === 0) return onSave('Add at least one item.', 'error')
    for (const item of items) {
      if (!item.name.trim()) return onSave('Every purchase line requires an item name.', 'error')
      const q = Number(item.qty)
      const r = Number(item.rate)
      if (!Number.isFinite(q) || q <= 0) return onSave(`Quantity for "${item.name}" must be greater than zero.`, 'error')
      if (!Number.isFinite(r) || r <= 0) return onSave(`Rate for "${item.name}" must be greater than zero.`, 'error')
    }

    savingRef.current = true
    setSaving(true)
    try {
      const selected = (await supplierService.searchSuppliers(supplier)).find(
        s => s.name.toLowerCase() === supplier.trim().toLowerCase()
      )
      const draft = await purchaseService.createPurchase({
        supplierId: selected?.id,
        supplierName: supplier.trim(),
        date,
        expectedDate,
        paymentMode: paymentMode as PaymentMode,
        discount: parseFloat(discount) || 0,
        items: items.map(item => ({
          id: item.productId || item.id,
          productId: item.productId,
          name: item.name.trim(),
          qty: Number(item.qty),
          unit: item.unit,
          rate: Number(item.rate),
          gstPct: Number(item.gstPct) || 0,
          amount: roundMoney(Number(item.qty) * Number(item.rate)),
        })),
        notes,
        reference: billNo,
      })
      if (asDraft) {
        onSave(`Purchase Order draft ${draft.id} saved for ${draft.supplier}`)
      } else {
        const confirmed = await purchaseService.confirmPurchase(draft.id)
        onSave(`Purchase Order ${confirmed.id} created for ${confirmed.supplier} · ₹${confirmed.total.toLocaleString('en-IN')}`)
      }
    } catch (error) {
      onSave(error instanceof Error ? error.message : 'Could not save the purchase.', 'error')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 100 }} />
      <div
        role="dialog"
        aria-modal="true"
        data-testid="purchase-drawer"
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          bottom: 0,
          width: 780,
          maxWidth: '96vw',
          background: '#FFFFFF',
          zIndex: 101,
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '-8px 0 32px rgba(0,0,0,0.12)',
        }}
      >
        <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
          <div>
            <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--foreground)' }}>New Purchase Order</div>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 1 }}>Number assigned automatically on save</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Btn label="Save as Draft" disabled={saving} onClick={() => void handleSave(true)} />
            <Btn label={saving ? 'Saving…' : 'Confirm Purchase'} disabled={saving} onClick={() => void handleSave(false)} accent testId="purchase-save" />
            <button
              aria-label="Close purchase drawer"
              onClick={onClose}
              style={{
                width: 32,
                height: 32,
                borderRadius: 6,
                border: '1px solid var(--border)',
                background: 'transparent',
                cursor: 'pointer',
                fontSize: 17,
                color: 'var(--muted-foreground)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              ×
            </button>
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '24px', display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div style={{ gridColumn: '1 / -1' }}>
              <Label text="Supplier *" />
              <div style={{ position: 'relative' }}>
                <input
                  data-testid="purchase-supplier-selector"
                  value={supplier}
                  onChange={e => {
                    setSupplier(e.target.value)
                    setShowSuggestions(true)
                    supplierService.searchSuppliers(e.target.value).then(setSupplierSuggestions).catch(() => {})
                  }}
                  placeholder="Search or type supplier name..."
                  onFocus={() => setShowSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                  style={inputStyle}
                  onFocusCapture={e => (e.currentTarget.style.borderColor = 'var(--accent)')}
                  onBlurCapture={e => (e.currentTarget.style.borderColor = 'var(--border)')}
                />
                {showSuggestions && suggestions.length > 0 && (
                  <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 10, background: '#FFFFFF', border: '1px solid var(--border)', borderRadius: 6, boxShadow: '0 4px 16px rgba(0,0,0,0.1)', marginTop: 2 }}>
                    {suggestions.map(s => (
                      <div
                        key={s}
                        onMouseDown={e => {
                          e.preventDefault()
                          setSupplier(s)
                          setShowSuggestions(false)
                        }}
                        onClick={() => {
                          setSupplier(s)
                          setShowSuggestions(false)
                        }}
                        style={{ padding: '9px 14px', fontSize: 13, cursor: 'pointer', color: 'var(--foreground)' }}
                        onMouseEnter={e => (e.currentTarget.style.background = 'var(--muted)')}
                        onMouseLeave={e => (e.currentTarget.style.background = '#FFFFFF')}
                      >
                        {s}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div>
              <Label text="Supplier Bill / Invoice No." />
              <input value={billNo} onChange={e => setBillNo(e.target.value)} placeholder="e.g. SUP/INV/2026/042" style={inputStyle} />
            </div>

            <div>
              <Label text="Payment Mode" />
              <select data-testid="purchase-payment-mode" value={paymentMode} onChange={e => setPaymentMode(e.target.value)} style={selectStyle}>
                {PAYMENT_MODES.map(m => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </div>

            <div>
              <Label text="Purchase Date" />
              <input type="date" value={date} onChange={e => setDate(e.target.value)} style={inputStyle} />
            </div>

            <div>
              <Label text="Expected Delivery Date" />
              <input type="date" value={expectedDate} onChange={e => setExpectedDate(e.target.value)} style={inputStyle} />
            </div>
          </div>

          <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'visible' }}>
            <div style={{ padding: '11px 16px', background: 'var(--background)', borderBottom: '1px solid var(--border)', borderRadius: '8px 8px 0 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--foreground)' }}>Purchase Items</span>
              <button
                type="button"
                onClick={addItem}
                style={{ padding: '5px 12px', borderRadius: 5, border: '1px solid var(--accent)', background: '#EEF4FB', color: 'var(--accent)', cursor: 'pointer', fontSize: 12.5, fontWeight: 600, fontFamily: 'inherit' }}
              >
                + Add Item
              </button>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#F6F8FA' }}>
                  {['Item Name', 'Qty', 'Unit', 'Rate (₹)', 'GST %', 'Amount', ''].map(h => (
                    <th key={h} style={{ padding: '8px 10px', fontSize: 11, fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', borderBottom: '1px solid var(--border)', textAlign: h === 'Amount' ? 'right' : 'left' }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((item, i) => {
                  const amt = (parseFloat(item.qty) || 0) * (parseFloat(item.rate) || 0)
                  const gst = (amt * (parseFloat(item.gstPct) || 0)) / 100
                  const unitOptions = UNITS.includes(item.unit) ? UNITS : [item.unit, ...UNITS]
                  const showDropdown = activeProductRow === item.id && productSuggestions.length > 0
                  return (
                    <tr key={item.id} style={{ borderBottom: i < items.length - 1 ? '1px solid var(--border)' : 'none' }}>
                      <td style={{ padding: '7px 8px', position: 'relative' }}>
                        <input
                          data-testid="purchase-product-selector"
                          value={item.name}
                          onChange={e => {
                            const val = e.target.value
                            setItems(prev => prev.map(row => (row.id === item.id ? { ...row, name: val, productId: undefined } : row)))
                            setActiveProductRow(item.id)
                            inventoryService.searchProducts(val).then(res => setProductSuggestions(res.slice(0, 6))).catch(() => {})
                          }}
                          onFocus={() => {
                            setActiveProductRow(item.id)
                            inventoryService.searchProducts(item.name).then(res => setProductSuggestions(res.slice(0, 6))).catch(() => {})
                          }}
                          onBlur={() => setTimeout(() => setActiveProductRow(curr => (curr === item.id ? null : curr)), 150)}
                          placeholder="Item / product name..."
                          style={{ ...inputStyle, width: '100%', minWidth: 180 }}
                        />
                        {showDropdown && (
                          <div style={{ position: 'absolute', top: 'calc(100% - 4px)', left: 8, right: 8, zIndex: 30, background: '#FFFFFF', border: '1px solid var(--border)', borderRadius: 6, boxShadow: '0 4px 16px rgba(0,0,0,0.12)', maxHeight: 220, overflowY: 'auto' }}>
                            {productSuggestions.map(product => (
                              <div
                                key={product.id}
                                data-testid={`purchase-product-option-${product.id}`}
                                onMouseDown={e => {
                                  e.preventDefault()
                                  selectProductForRow(item.id, product)
                                }}
                                onClick={() => selectProductForRow(item.id, product)}
                                style={{ padding: '9px 14px', fontSize: 13, cursor: 'pointer', color: 'var(--foreground)', borderBottom: '1px solid var(--border)' }}
                                onMouseEnter={e => (e.currentTarget.style.background = '#F1F5F9')}
                                onMouseLeave={e => (e.currentTarget.style.background = '#FFFFFF')}
                              >
                                <div style={{ fontWeight: 500 }}>{product.name}</div>
                                <div style={{ fontSize: 11, color: 'var(--muted-foreground)' }}>
                                  {product.sku} · ₹{product.purchaseRate} · Stock: {product.stock}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '7px 6px', width: 70 }}>
                        <input
                          value={item.qty}
                          onChange={e => updateItem(item.id, 'qty', e.target.value)}
                          type="number"
                          min="0"
                          step="any"
                          data-testid="purchase-quantity"
                          style={{ ...inputStyle, width: 64, textAlign: 'center' }}
                        />
                      </td>
                      <td style={{ padding: '7px 6px', width: 88 }}>
                        <select value={item.unit} onChange={e => updateItem(item.id, 'unit', e.target.value)} style={{ ...selectStyle, width: 80 }}>
                          {unitOptions.map(u => (
                            <option key={u} value={u}>{u}</option>
                          ))}
                        </select>
                      </td>
                      <td style={{ padding: '7px 6px', width: 90 }}>
                        <input
                          value={item.rate}
                          onChange={e => updateItem(item.id, 'rate', e.target.value)}
                          type="number"
                          min="0"
                          step="any"
                          placeholder="0.00"
                          data-testid="purchase-rate"
                          style={{ ...inputStyle, width: 82, textAlign: 'right' }}
                        />
                      </td>
                      <td style={{ padding: '7px 6px', width: 80 }}>
                        <select value={item.gstPct} onChange={e => updateItem(item.id, 'gstPct', e.target.value)} style={{ ...selectStyle, width: 72 }}>
                          {GST_RATES.map(r => (
                            <option key={r} value={r}>{r}%</option>
                          ))}
                        </select>
                      </td>
                      <td style={{ padding: '7px 8px', textAlign: 'right', fontSize: 13, fontWeight: 600, color: 'var(--foreground)', whiteSpace: 'nowrap', width: 100 }}>
                        <div>₹{amt.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div>
                        {gst > 0 && <div style={{ fontSize: 11, color: 'var(--muted-foreground)', fontWeight: 400 }}>+₹{gst.toFixed(0)} GST</div>}
                      </td>
                      <td style={{ padding: '7px 6px', width: 36 }}>
                        {items.length > 1 && (
                          <button
                            type="button"
                            aria-label="Remove item"
                            onClick={() => removeItem(item.id)}
                            style={{ width: 26, height: 26, borderRadius: 5, border: '1px solid var(--border)', background: 'transparent', cursor: 'pointer', color: 'var(--danger)', fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          >
                            ×
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 280px', gap: 20 }}>
            <div>
              <Label text="Notes / Remarks" />
              <textarea
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Delivery instructions, quality notes, special requirements..."
                rows={4}
                style={{ ...inputStyle, width: '100%', resize: 'vertical', fontFamily: 'inherit', paddingTop: 8, height: 'auto' }}
              />
            </div>

            <div style={{ background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 8, padding: '16px' }}>
              {[
                { label: 'Subtotal', value: `₹${subtotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` },
                { label: 'GST', value: `₹${gstTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` },
              ].map(r => (
                <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 13, color: 'var(--muted-foreground)' }}>
                  <span>{r.label}</span>
                  <span data-testid={r.label === 'Subtotal' ? 'purchase-subtotal' : 'purchase-gst'} style={{ color: 'var(--foreground)' }}>{r.value}</span>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, fontSize: 13 }}>
                <span style={{ color: 'var(--muted-foreground)' }}>Discount (₹)</span>
                <input
                  data-testid="purchase-discount"
                  value={discount}
                  onChange={e => setDiscount(e.target.value)}
                  type="number"
                  min="0"
                  step="any"
                  style={{ ...inputStyle, width: 90, textAlign: 'right', fontSize: 13 }}
                />
              </div>
              <div style={{ borderTop: '2px solid var(--border)', paddingTop: 10, display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--foreground)' }}>Total</span>
                <span data-testid="purchase-total" style={{ fontSize: 17, fontWeight: 800, color: 'var(--primary)' }}>
                  ₹{total.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

const inputStyle: React.CSSProperties = {
  height: 34,
  padding: '0 10px',
  border: '1px solid var(--border)',
  borderRadius: 6,
  outline: 'none',
  fontSize: 13,
  color: 'var(--foreground)',
  background: '#FFFFFF',
  fontFamily: 'inherit',
  width: '100%',
  boxSizing: 'border-box',
}

const selectStyle: React.CSSProperties = {
  height: 34,
  padding: '0 8px',
  border: '1px solid var(--border)',
  borderRadius: 6,
  outline: 'none',
  fontSize: 13,
  color: 'var(--foreground)',
  background: '#FFFFFF',
  fontFamily: 'inherit',
  cursor: 'pointer',
  width: '100%',
}

function Label({ text }: { text: string }) {
  return <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--foreground)', marginBottom: 5 }}>{text}</div>
}

function Btn({
  label,
  onClick,
  accent,
  disabled,
  testId,
}: {
  label: string
  onClick: () => void
  accent?: boolean
  disabled?: boolean
  testId?: string
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      disabled={disabled}
      style={{
        padding: '7px 16px',
        borderRadius: 6,
        border: accent ? 'none' : '1px solid var(--border)',
        background: accent ? 'var(--accent)' : '#FFFFFF',
        color: accent ? '#FFFFFF' : 'var(--foreground)',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.6 : 1,
        fontSize: 13,
        fontFamily: 'inherit',
        fontWeight: accent ? 600 : 500,
      }}
      onMouseEnter={e => {
        if (!disabled) e.currentTarget.style.opacity = '0.88'
      }}
      onMouseLeave={e => {
        if (!disabled) e.currentTarget.style.opacity = '1'
      }}
    >
      {label}
    </button>
  )
}
