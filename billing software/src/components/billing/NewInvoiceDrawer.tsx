import { useEffect, useRef, useState } from 'react'
import { customerService } from '../../services/customerService'
import { calculateInvoiceTotals, roundMoney } from '../../domain/calculations'
import type { CalculableLine, InvoiceLineInput, PaymentMode } from '../../domain/types'
import { localDateISO, required } from '../../shared/validation'
import { billingService } from '../../services/billingService'
import { inventoryService } from '../../services/inventoryService'
import { settingsService } from '../../services/settingsService'
import type { StockItem } from '../../types/inventory'

type LineItem = InvoiceLineInput

interface Props {
  onClose: () => void
  onSave: (msg: string) => void
  onError?: (msg: string) => void
}

const GST_RATES = ['0', '5', '12', '18', '28']
const UNITS = ['pcs', 'length', 'feet', 'meter', 'kg', 'bundle', 'set', 'box', 'pack', 'roll', 'sheet', 'ltr', 'strips', 'bags', 'metres', 'units']

const newLine = (): LineItem => ({
  id: crypto.randomUUID(),
  description: '',
  qty: '1',
  unit: 'pcs',
  rate: '',
  gstPct: String(settingsService.getTax().defaultRate ?? 18),
})

export default function NewInvoiceDrawer({ onClose, onSave, onError }: Props) {
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const [customer, setCustomer] = useState('')
  const [date, setDate] = useState(() => localDateISO())
  const [dueDate, setDueDate] = useState('')
  const [paymentMode, setPaymentMode] = useState('Cash')
  const [notes, setNotes] = useState(() => settingsService.getInvoice().defaultNotes || '')
  const [items, setItems] = useState<LineItem[]>([newLine()])
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [discount, setDiscount] = useState('0')
  const [products, setProducts] = useState<StockItem[]>([])
  const [customerSuggestions, setCustomerSuggestions] = useState<{ name: string }[]>([])

  useEffect(() => {
    inventoryService.listProducts().then(setProducts).catch(() => {})
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const suggestions =
    customer.length > 0
      ? customerSuggestions
          .filter(c => c.name.toLowerCase().includes(customer.toLowerCase()))
          .slice(0, 5)
          .map(c => c.name)
      : []

  const updateItem = (id: string, field: keyof LineItem, value: string) => {
    setItems(prev => prev.map(it => (it.id === id ? { ...it, [field]: value } : it)))
  }

  const removeItem = (id: string) => setItems(prev => prev.filter(it => it.id !== id))
  const addItem = () => setItems(prev => [...prev, newLine()])

  const calculationLines: CalculableLine[] = items.map(it => ({
    quantity: Math.max(0, parseFloat(it.qty) || 0),
    rate: Math.max(0, parseFloat(it.rate) || 0),
    taxRate: Math.min(100, Math.max(0, parseFloat(it.gstPct) || 0)),
  }))
  const discountNum = Math.max(0, parseFloat(discount) || 0)
  const totals = calculateInvoiceTotals(calculationLines, discountNum)
  const { subtotal, taxTotal: gstTotal, total } = totals

  const handleSave = async (asDraft = false) => {
    if (savingRef.current) return
    const customerError = required(customer, 'Customer is required')
    if (customerError) {
      onError?.(customerError)
      return
    }
    if (items.length === 0) {
      onError?.('Add at least one item to the invoice.')
      return
    }
    for (const item of items) {
      if (!item.description.trim()) {
        onError?.('Every line item needs a description.')
        return
      }
      const q = Number(item.qty)
      const r = Number(item.rate)
      if (!Number.isFinite(q) || q <= 0) {
        onError?.(`Quantity for "${item.description}" must be greater than zero.`)
        return
      }
      if (!Number.isFinite(r) || r < 0) {
        onError?.(`Rate for "${item.description}" must be a valid non-negative number.`)
        return
      }
    }

    savingRef.current = true
    setSaving(true)
    try {
      const selected = (await customerService.searchCustomers(customer)).find(
        c => c.name.toLowerCase() === customer.trim().toLowerCase()
      )
      const invoice = await billingService.createInvoice({
        customerId: selected?.id,
        customerName: customer.trim(),
        date,
        dueDate: dueDate || date,
        paymentMode: paymentMode as PaymentMode,
        items: items.map(item => ({
          id: item.id,
          productId: item.productId,
          description: item.description.trim(),
          qty: Number(item.qty),
          unit: item.unit,
          rate: Number(item.rate),
          gstPct: Number(item.gstPct) || 0,
          amount: roundMoney(Number(item.qty) * Number(item.rate)),
        })),
        discount: Number(discount) || 0,
        notes,
        isDraft: asDraft,
      })
      onSave(
        asDraft
          ? `Draft ${invoice.id} saved for ${invoice.customer}`
          : `Invoice ${invoice.id} created for ${invoice.customer} · ₹${invoice.total.toLocaleString('en-IN')}`
      )
    } catch (error) {
      onError?.(error instanceof Error ? error.message : 'Invoice could not be saved.')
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
        {/* Header */}
        <div
          style={{
            padding: '16px 24px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexShrink: 0,
          }}
        >
          <div>
            <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--foreground)' }}>New Invoice</div>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 1 }}>Number assigned automatically on save</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Btn label="Save as Draft" onClick={() => void handleSave(true)} disabled={saving} />
            <Btn label={saving ? 'Saving…' : 'Create Invoice'} onClick={() => void handleSave(false)} accent disabled={saving} testId="billing-save" />
            <button
              aria-label="Close new invoice drawer"
              data-testid="billing-close"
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

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '24px', display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Party & Invoice info */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div>
              <Label text="Customer *" />
              <div style={{ position: 'relative' }}>
                <Input
                  testId="billing-customer"
                  value={customer}
                  onChange={v => {
                    setCustomer(v)
                    setShowSuggestions(true)
                    customerService.searchCustomers(v).then(setCustomerSuggestions).catch(() => {})
                  }}
                  placeholder="Search or type customer name..."
                  onFocus={() => setShowSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                />
                {showSuggestions && suggestions.length > 0 && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      zIndex: 10,
                      background: '#FFFFFF',
                      border: '1px solid var(--border)',
                      borderRadius: 6,
                      boxShadow: '0 4px 16px rgba(0,0,0,0.1)',
                      marginTop: 2,
                    }}
                  >
                    {suggestions.map(s => (
                      <div
                        key={s}
                        data-testid="billing-customer-option"
                        onMouseDown={e => {
                          e.preventDefault()
                          setCustomer(s)
                          setShowSuggestions(false)
                        }}
                        onClick={() => {
                          setCustomer(s)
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
              <Label text="Payment Mode" />
              <select
                data-testid="billing-payment-mode"
                value={paymentMode}
                onChange={e => setPaymentMode(e.target.value)}
                style={selectStyle}
              >
                {['Cash', 'UPI', 'NEFT', 'RTGS', 'Cheque', 'Credit', 'Card'].map(m => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </div>

            <div>
              <Label text="Invoice Date" />
              <input type="date" value={date} onChange={e => setDate(e.target.value)} style={inputStyle} />
            </div>

            <div>
              <Label text="Due Date" />
              <input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} style={inputStyle} />
            </div>
          </div>

          {/* Items table */}
          <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
            <div style={{ padding: '11px 16px', background: 'var(--background)', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--foreground)' }}>Items / Services</span>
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
                  {['Description', 'Qty', 'Unit', 'Rate (₹)', 'GST %', 'Amount', ''].map(h => (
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
                  return (
                    <tr key={item.id} style={{ borderBottom: i < items.length - 1 ? '1px solid var(--border)' : 'none' }}>
                      <td style={{ padding: '7px 8px' }}>
                        <input
                          data-testid="billing-product"
                          value={item.description}
                          onChange={e => {
                            const value = e.target.value
                            const product = products.find(stock => stock.name.toLowerCase() === value.trim().toLowerCase())
                            setItems(prev =>
                              prev.map(line => {
                                if (line.id !== item.id) return line
                                if (product) {
                                  return {
                                    ...line,
                                    description: value,
                                    productId: product.id,
                                    unit: product.unit,
                                    rate: String(product.sellingRate),
                                    gstPct: String(product.gstPct),
                                  }
                                }
                                return { ...line, description: value, productId: undefined }
                              })
                            )
                          }}
                          list="billing-products"
                          placeholder="Item description..."
                          style={{ ...inputStyle, width: '100%', minWidth: 180 }}
                        />
                      </td>
                      <td style={{ padding: '7px 6px', width: 70 }}>
                        <input
                          data-testid="billing-quantity"
                          value={item.qty}
                          onChange={e => updateItem(item.id, 'qty', e.target.value)}
                          type="number"
                          min="0"
                          step="any"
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
                          data-testid="billing-rate"
                          value={item.rate}
                          onChange={e => updateItem(item.id, 'rate', e.target.value)}
                          type="number"
                          min="0"
                          step="any"
                          placeholder="0.00"
                          style={{ ...inputStyle, width: 82, textAlign: 'right' }}
                        />
                      </td>
                      <td style={{ padding: '7px 6px', width: 80 }}>
                        <select data-testid="billing-gst" value={item.gstPct} onChange={e => updateItem(item.id, 'gstPct', e.target.value)} style={{ ...selectStyle, width: 72 }}>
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

          {/* Totals + Notes */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 280px', gap: 20 }}>
            <div>
              <Label text="Notes / Terms" />
              <textarea
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Payment terms, delivery notes, additional instructions..."
                rows={4}
                style={{ ...inputStyle, width: '100%', height: 'auto', resize: 'vertical', fontFamily: 'inherit', paddingTop: 8 }}
              />
            </div>

            <div style={{ background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 8, padding: '16px' }}>
              {[
                { label: 'Subtotal', value: `₹${subtotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`, testId: 'billing-subtotal' },
                { label: 'GST', value: `₹${gstTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`, testId: 'billing-gst-total' },
              ].map(r => (
                <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 13, color: 'var(--muted-foreground)' }}>
                  <span>{r.label}</span>
                  <span data-testid={r.testId} style={{ color: 'var(--foreground)' }}>{r.value}</span>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, fontSize: 13 }}>
                <span style={{ color: 'var(--muted-foreground)' }}>Discount (₹)</span>
                <input
                  data-testid="billing-discount"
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
                <span data-testid="billing-total" style={{ fontSize: 17, fontWeight: 800, color: 'var(--primary)' }}>
                  ₹{total.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <datalist id="billing-products">
        {products.map(item => (
          <option key={item.id} value={item.name}>
            {item.sku} · ₹{item.sellingRate}
          </option>
        ))}
      </datalist>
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

function Input({
  value,
  onChange,
  placeholder,
  onFocus,
  onBlur,
  testId,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  onFocus?: () => void
  onBlur?: () => void
  testId?: string
}) {
  return (
    <input
      data-testid={testId}
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      onFocus={e => {
        e.currentTarget.style.borderColor = 'var(--accent)'
        onFocus?.()
      }}
      onBlur={e => {
        e.currentTarget.style.borderColor = 'var(--border)'
        onBlur?.()
      }}
      style={inputStyle}
    />
  )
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
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      style={{
        padding: '7px 16px',
        borderRadius: 6,
        border: accent ? 'none' : '1px solid var(--border)',
        background: accent ? 'var(--accent)' : '#FFFFFF',
        color: accent ? '#FFFFFF' : 'var(--secondary-foreground)',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.6 : 1,
        fontSize: 13,
        fontFamily: 'inherit',
        fontWeight: 500,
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
