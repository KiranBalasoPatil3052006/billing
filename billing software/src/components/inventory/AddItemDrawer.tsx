import { useEffect, useId, useState } from 'react'
import {
  DEFAULT_ITEM_CATEGORIES,
  DEFAULT_ITEM_UNITS,
  getCategoryConfig,
} from '../../constants/inventory'
import type { ItemCategory, ItemUnit, StockItem } from '../../types/inventory'
import type { CreateProductInput } from '../../services/inventoryRepository'
import { supplierService } from '../../services/supplierService'

interface Props {
  editItem?: StockItem
  onClose: () => void
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
  onSave?: (input: CreateProductInput) => void | Promise<void>
}

const GST_RATES = [0, 5, 12, 18, 28]

export default function AddItemDrawer({ editItem, onClose, onAction, onSave }: Props) {
  const uid = useId()
  const isEditing = Boolean(editItem)

  const [name, setName] = useState(editItem?.name ?? '')
  const [sku, setSku] = useState(editItem?.sku ?? '')
  const [brand, setBrand] = useState(editItem?.brand ?? '')
  const [category, setCategory] = useState<ItemCategory | ''>(editItem?.category ?? '')
  const [unit, setUnit] = useState<ItemUnit | ''>(editItem?.unit ?? '')
  const [openingStock, setOpeningStock] = useState(editItem ? String(editItem.stock) : '')
  const [minStock, setMinStock] = useState(editItem ? String(editItem.minStock) : '')
  const [maxStock, setMaxStock] = useState(editItem ? String(editItem.maxStock) : '')
  const [location, setLocation] = useState(editItem?.location ?? '')
  const [purchaseRate, setPurchaseRate] = useState(editItem ? String(editItem.purchaseRate) : '')
  const [sellingRate, setSellingRate] = useState(editItem ? String(editItem.sellingRate) : '')
  const [mrp, setMrp] = useState(editItem ? String(editItem.mrp) : '')
  const [gstRate, setGstRate] = useState(editItem?.gstPct ?? 18)
  const [supplier, setSupplier] = useState(editItem?.supplier ?? '')
  const [description, setDescription] = useState(editItem?.description ?? '')
  const [suppliers, setSuppliers] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    supplierService
      .listSuppliers()
      .then(list => setSuppliers(list.map(s => s.name)))
      .catch(() => {})
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const pr = parseFloat(purchaseRate) || 0
  const sr = parseFloat(sellingRate) || 0
  const markupPct = pr > 0 ? (((sr - pr) / pr) * 100).toFixed(1) : null
  const grossMarginPct = sr > 0 ? (((sr - pr) / sr) * 100).toFixed(1) : null
  const marginAmt = (sr - pr).toFixed(2)
  const marginColor =
    sr - pr > 0 ? '#1D5FA7' : sr - pr < 0 ? '#0F2A44' : '#64748B'

  function suggestSKU() {
    if (!name || !category) return
    const prefix = String(category).slice(0, 3).toUpperCase()
    const words = name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(w => w.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase())
      .filter(Boolean)
      .join('-')
    setSku(`${prefix}-${words || 'ITEM'}-${Math.floor(Math.random() * 900 + 100)}`)
  }

  async function handleSave() {
    if (saving) return
    if (!name.trim()) return onAction('Item name is required', 'error')
    if (!category) return onAction('Category is required', 'error')
    if (!unit) return onAction('Unit is required', 'error')
    const prVal = Number(purchaseRate)
    const srVal = Number(sellingRate)
    const mrpVal = mrp ? Number(mrp) : srVal
    const stockVal = openingStock ? Number(openingStock) : 0
    const minVal = minStock ? Number(minStock) : 0
    const maxVal = maxStock ? Number(maxStock) : 0
    if (!purchaseRate || !Number.isFinite(prVal) || prVal < 0) return onAction('Enter a valid non-negative purchase rate.', 'error')
    if (!sellingRate || !Number.isFinite(srVal) || srVal < 0) return onAction('Enter a valid non-negative selling rate.', 'error')
    if (!Number.isFinite(mrpVal) || mrpVal < 0) return onAction('MRP must be non-negative.', 'error')
    if (!isEditing && (!Number.isFinite(stockVal) || stockVal < 0)) return onAction('Opening stock cannot be negative.', 'error')
    if (!Number.isFinite(minVal) || minVal < 0 || !Number.isFinite(maxVal) || maxVal < 0) {
      return onAction('Stock thresholds cannot be negative.', 'error')
    }

    setSaving(true)
    try {
      await onSave?.({
        name: name.trim(),
        sku: sku.trim() || `MT-${Date.now().toString(36).toUpperCase()}`,
        brand: brand.trim() || 'Generic',
        category: category as ItemCategory,
        unit: unit as ItemUnit,
        stock: stockVal,
        minStock: minVal,
        maxStock: maxVal,
        location: location.trim() || 'Main Store',
        purchaseRate: prVal,
        sellingRate: srVal,
        mrp: mrpVal,
        gstPct: gstRate,
        supplier: supplier.trim() || 'Murali Traders',
        description: description.trim() || undefined,
      })
    } finally {
      setSaving(false)
    }
  }

  const categoryOptions = [...DEFAULT_ITEM_CATEGORIES]
  if (category && !categoryOptions.some(o => o.value === category)) {
    categoryOptions.unshift({ value: category as never, label: getCategoryConfig(category).label as never })
  }
  const unitOptions = [...DEFAULT_ITEM_UNITS]
  if (unit && !unitOptions.some(o => o.value === unit)) {
    unitOptions.unshift({ value: unit as never, label: unit as never })
  }

  const labelStyle: React.CSSProperties = { fontSize: 12.5, fontWeight: 500, color: '#334155', display: 'block', marginBottom: 5 }
  const inputStyle: React.CSSProperties = { width: '100%', height: 38, padding: '0 11px', border: '1px solid #E2E8F0', borderRadius: 7, fontSize: 13.5, fontFamily: 'inherit', color: '#0F172A', background: '#FFFFFF', outline: 'none', boxSizing: 'border-box' }
  const sectionTitle: React.CSSProperties = { fontSize: 13, fontWeight: 700, color: '#0F2A44', marginBottom: 14, paddingBottom: 8, borderBottom: '2px solid #EEF4FB', display: 'flex', alignItems: 'center', gap: 8 }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 200, display: 'flex', justifyContent: 'flex-end' }} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div role="dialog" aria-modal="true" data-testid="inventory-drawer" style={{ width: 680, maxWidth: '96vw', height: '100%', background: '#FFFFFF', display: 'flex', flexDirection: 'column', boxShadow: '-8px 0 32px rgba(0,0,0,0.14)' }}>
        <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#F6F8FA', flexShrink: 0 }}>
          <div>
            <h2 data-testid="inventory-drawer-title" style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0F172A' }}>
              {isEditing ? `Edit Item — ${editItem?.sku}` : 'Add New Item'}
            </h2>
            <p style={{ margin: '3px 0 0', fontSize: 12.5, color: '#64748B' }}>
              {isEditing ? 'Update item pricing, category, or threshold details' : 'Fill in item details to add it to your inventory'}
            </p>
          </div>
          <button aria-label="Close item drawer" onClick={onClose} style={{ width: 32, height: 32, borderRadius: 8, border: '1px solid #E2E8F0', background: '#FFFFFF', cursor: 'pointer', fontSize: 16, color: '#64748B', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            ×
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
            <section>
              <div style={sectionTitle}>Basic Information</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelStyle} htmlFor={`${uid}-name`}>Item Name *</label>
                  <input data-testid="inventory-name" id={`${uid}-name`} style={inputStyle} placeholder="e.g. GI Pipe 2 inch Class B" value={name} onChange={e => setName(e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle} htmlFor={`${uid}-sku`}>SKU Code</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input data-testid="inventory-sku" id={`${uid}-sku`} style={{ ...inputStyle, fontFamily: 'monospace', flex: 1 }} placeholder="Auto-generate or type" value={sku} onChange={e => setSku(e.target.value)} />
                    <button type="button" onClick={suggestSKU} title="Auto-suggest SKU" style={{ height: 38, padding: '0 12px', borderRadius: 7, border: '1px solid #E2E8F0', background: '#F1F5F9', cursor: 'pointer', fontSize: 13, color: '#334155', fontFamily: 'inherit', whiteSpace: 'nowrap', flexShrink: 0 }}>
                       Suggest
                    </button>
                  </div>
                </div>
                <div>
                  <label style={labelStyle} htmlFor={`${uid}-brand`}>Brand / Make</label>
                  <input id={`${uid}-brand`} style={inputStyle} placeholder="e.g. Tata, Jindal, Apollo" value={brand} onChange={e => setBrand(e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle} htmlFor={`${uid}-cat`}>Category *</label>
                  <select data-testid="inventory-category" id={`${uid}-cat`} style={{ ...inputStyle, cursor: 'pointer' }} value={category} onChange={e => setCategory(e.target.value as ItemCategory | '')}>
                    <option value="">Select category…</option>
                    {categoryOptions.map(o => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={labelStyle} htmlFor={`${uid}-unit`}>Unit *</label>
                  <select data-testid="inventory-unit" id={`${uid}-unit`} style={{ ...inputStyle, cursor: 'pointer' }} value={unit} onChange={e => setUnit(e.target.value as ItemUnit | '')}>
                    <option value="">Select unit…</option>
                    {unitOptions.map(o => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelStyle} htmlFor={`${uid}-desc`}>Description (optional)</label>
                  <input id={`${uid}-desc`} style={inputStyle} placeholder="Dimensions, wall thickness, spec notes..." value={description} onChange={e => setDescription(e.target.value)} />
                </div>
              </div>
            </section>

            <section>
              <div style={sectionTitle}> Stock Information</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                {!isEditing && (
                  <div>
                    <label style={labelStyle} htmlFor={`${uid}-open`}>Opening Stock</label>
                    <input data-testid="inventory-opening-stock" id={`${uid}-open`} type="number" step="any" style={inputStyle} placeholder="0" value={openingStock} onChange={e => setOpeningStock(e.target.value)} min={0} />
                  </div>
                )}
                <div>
                  <label style={labelStyle} htmlFor={`${uid}-loc`}>Storage Location</label>
                  <input id={`${uid}-loc`} style={inputStyle} placeholder="e.g. Bay A-1, Main Yard" value={location} onChange={e => setLocation(e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle} htmlFor={`${uid}-min`}>Minimum Stock <span style={{ fontSize: 11, color: '#64748B', fontWeight: 400 }}>(low-stock alert)</span></label>
                  <input data-testid="inventory-min-stock" id={`${uid}-min`} type="number" step="any" style={inputStyle} placeholder="e.g. 20" value={minStock} onChange={e => setMinStock(e.target.value)} min={0} />
                </div>
                <div>
                  <label style={labelStyle} htmlFor={`${uid}-max`}>Maximum Stock</label>
                  <input data-testid="inventory-max-stock" id={`${uid}-max`} type="number" step="any" style={inputStyle} placeholder="e.g. 200" value={maxStock} onChange={e => setMaxStock(e.target.value)} min={0} />
                </div>
              </div>
            </section>

            <section>
              <div style={sectionTitle}> Pricing</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <div>
                  <label style={labelStyle} htmlFor={`${uid}-pr`}>Purchase Rate (₹) *</label>
                  <div style={{ position: 'relative' }}>
                    <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 14, color: '#64748B' }}>₹</span>
                    <input data-testid="inventory-purchase-rate" id={`${uid}-pr`} type="number" style={{ ...inputStyle, paddingLeft: 24 }} placeholder="0.00" value={purchaseRate} onChange={e => setPurchaseRate(e.target.value)} min={0} step="0.01" />
                  </div>
                </div>
                <div>
                  <label style={labelStyle} htmlFor={`${uid}-sr`}>Selling Rate (₹) *</label>
                  <div style={{ position: 'relative' }}>
                    <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 14, color: '#64748B' }}>₹</span>
                    <input data-testid="inventory-selling-rate" id={`${uid}-sr`} type="number" style={{ ...inputStyle, paddingLeft: 24 }} placeholder="0.00" value={sellingRate} onChange={e => setSellingRate(e.target.value)} min={0} step="0.01" />
                  </div>
                </div>
                <div>
                  <label style={labelStyle} htmlFor={`${uid}-mrp`}>MRP (₹)</label>
                  <div style={{ position: 'relative' }}>
                    <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 14, color: '#64748B' }}>₹</span>
                    <input data-testid="inventory-mrp" id={`${uid}-mrp`} type="number" style={{ ...inputStyle, paddingLeft: 24 }} placeholder="0.00" value={mrp} onChange={e => setMrp(e.target.value)} min={0} step="0.01" />
                  </div>
                </div>
                <div>
                  <label style={labelStyle} htmlFor={`${uid}-gst`}>GST Rate</label>
                  <select id={`${uid}-gst`} style={{ ...inputStyle, cursor: 'pointer' }} value={gstRate} onChange={e => setGstRate(Number(e.target.value))}>
                    {GST_RATES.map(r => (
                      <option key={r} value={r}>{r}% GST</option>
                    ))}
                  </select>
                </div>
              </div>

              {(pr > 0 || sr > 0) && (
                <div style={{ marginTop: 14, padding: '12px 16px', background: sr - pr > 0 ? '#F1F5F9' : sr - pr < 0 ? '#F1F5F9' : '#F6F8FA', border: `1px solid ${marginColor}40`, borderRadius: 8, display: 'flex', gap: 24, alignItems: 'center', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: 11, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Profit / Unit</div>
                    <div style={{ fontSize: 18, fontWeight: 700, color: marginColor }}>₹{marginAmt}</div>
                  </div>
                  {grossMarginPct !== null && (
                    <div>
                      <div style={{ fontSize: 11, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Gross Margin %</div>
                      <div style={{ fontSize: 18, fontWeight: 700, color: marginColor }}>{grossMarginPct}%</div>
                    </div>
                  )}
                  {markupPct !== null && (
                    <div>
                      <div style={{ fontSize: 11, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Markup %</div>
                      <div style={{ fontSize: 18, fontWeight: 700, color: '#334155' }}>{markupPct}%</div>
                    </div>
                  )}
                  {gstRate > 0 && sr > 0 && (
                    <div>
                      <div style={{ fontSize: 11, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Selling (Incl. GST)</div>
                      <div style={{ fontSize: 18, fontWeight: 700, color: '#334155' }}>₹{(sr * (1 + gstRate / 100)).toFixed(2)}</div>
                    </div>
                  )}
                </div>
              )}
            </section>

            <section>
              <div style={sectionTitle}> Supplier Details</div>
              <div>
                <label style={labelStyle} htmlFor={`${uid}-sup`}>Preferred Supplier</label>
                <input id={`${uid}-sup`} list={`${uid}-suppliers-list`} style={inputStyle} placeholder="Select or type supplier name" value={supplier} onChange={e => setSupplier(e.target.value)} />
                <datalist id={`${uid}-suppliers-list`}>
                  {suppliers.map(s => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
            </section>
          </div>
        </div>

        <div style={{ padding: '16px 24px', borderTop: '1px solid #E2E8F0', display: 'flex', gap: 10, justifyContent: 'flex-end', background: '#F6F8FA', flexShrink: 0 }}>
          <button type="button" onClick={onClose} style={{ height: 40, padding: '0 20px', background: '#FFFFFF', color: '#334155', border: '1px solid #E2E8F0', borderRadius: 8, fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit' }}>
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            data-testid="inventory-save"
            onClick={() => void handleSave()}
            style={{ height: 40, padding: '0 24px', background: '#0F2A44', color: '#FFFFFF', border: 'none', borderRadius: 8, fontSize: 13.5, fontWeight: 600, cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1, fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 8 }}
          >
            {saving ? 'Saving…' : isEditing ? '✓ Update Item' : '✓ Save Item'}
          </button>
        </div>
      </div>
    </div>
  )
}
