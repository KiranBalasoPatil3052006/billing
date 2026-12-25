import { useEffect, useState } from 'react'
import type { Supplier, SupplierCategory } from '../../types/suppliers'
import { SUPPLIER_CATEGORY_CONFIG as CATEGORY_CONFIG } from '../../constants/suppliers'
import { isValidEmail, isValidGstin } from '../../shared/validation'

interface Props {
  editSupplier?: Supplier
  onClose: () => void
  onError?: (msg: string) => void
  onSave: (msg: string, form?: any) => Promise<void> | void
}

const STATES = [
  'Andhra Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra',
  'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim',
  'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
]

const PAYMENT_TERMS_OPTIONS = ['Immediate', 'Net 7 days', 'Net 15 days', 'Net 30 days', 'Net 45 days', 'Net 60 days']

export default function AddSupplierDrawer({ editSupplier, onClose, onError, onSave }: Props) {
  const isEditing = Boolean(editSupplier)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    name: editSupplier?.name ?? '',
    contact: editSupplier?.contact ?? '',
    category: (editSupplier?.category ?? 'hardware') as SupplierCategory,
    status: (editSupplier?.status ?? 'active') as Supplier['status'],
    phone: editSupplier?.phone ?? '',
    altPhone: editSupplier?.altPhone ?? '',
    email: editSupplier?.email ?? '',
    address: editSupplier?.address ?? '',
    city: editSupplier?.city ?? '',
    pincode: editSupplier?.pincode ?? '',
    state: editSupplier?.state || 'Telangana',
    gstin: editSupplier?.gstin ?? '',
    pan: editSupplier?.pan ?? '',
    creditLimit: editSupplier ? String(editSupplier.creditLimit) : '100000',
    paymentTerms: editSupplier?.paymentTerms || 'Net 30 days',
    bankName: editSupplier?.bankName ?? '',
    accountNumber: editSupplier?.accountNumber ?? '',
    ifsc: editSupplier?.ifsc ?? '',
    notes: editSupplier?.notes ?? '',
  })

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const set = (k: keyof typeof form) => (v: string) => setForm(prev => ({ ...prev, [k]: v }))
  const gstinValid = form.gstin.trim() ? isValidGstin(form.gstin) : null

  const handleSave = async () => {
    if (saving) return
    if (!form.name.trim()) return onError?.('Supplier name is required.')
    if (!form.phone.trim()) return onError?.('Supplier phone is required.')
    if (form.email.trim() && !isValidEmail(form.email)) return onError?.('Enter a valid email address.')
    if (form.gstin.trim() && !isValidGstin(form.gstin)) return onError?.('Enter a valid 15-character GSTIN.')
    const limit = Number(form.creditLimit || 0)
    if (!Number.isFinite(limit) || limit < 0) return onError?.('Credit limit cannot be negative.')

    setSaving(true)
    try {
      await onSave(`Supplier "${form.name.trim()}" added successfully`, {
        ...form,
        name: form.name.trim(),
        contact: form.contact.trim() || form.name.trim(),
        phone: form.phone.trim(),
        gstin: form.gstin.trim().toUpperCase(),
        pan: form.pan.trim().toUpperCase(),
        ifsc: form.ifsc.trim().toUpperCase(),
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 100 }} />
      <div role="dialog" aria-modal="true" data-testid="supplier-drawer" style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: 680, maxWidth: '96vw', background: '#FFFFFF', zIndex: 101, display: 'flex', flexDirection: 'column', boxShadow: '-8px 0 32px rgba(0,0,0,0.12)' }}>
        <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
          <div>
            <div data-testid="supplier-drawer-title" style={{ fontSize: 17, fontWeight: 700, color: 'var(--foreground)' }}>
              {isEditing ? `Edit Supplier — ${editSupplier?.id}` : 'Add New Supplier'}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 1 }}>Fill in supplier details to save account</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Btn label="Cancel" onClick={onClose} testId="supplier-cancel" />
            <Btn label={saving ? 'Saving…' : isEditing ? 'Update Supplier' : 'Save Supplier'} disabled={saving} onClick={() => void handleSave()} accent testId="supplier-save" />
            <button aria-label="Close supplier drawer" onClick={onClose} style={{ width: 32, height: 32, borderRadius: 6, border: '1px solid var(--border)', background: 'transparent', cursor: 'pointer', fontSize: 17, color: 'var(--muted-foreground)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>×</button>
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '24px', display: 'flex', flexDirection: 'column', gap: 24 }}>
          <Section title="Basic Information">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <Field label="Business / Supplier Name *" span={2}>
                <Input testId="supplier-name" value={form.name} onChange={set('name')} placeholder="e.g. Jindal Pipes Ltd" />
              </Field>
              <Field label="Contact Person *">
                <Input testId="supplier-contact" value={form.contact} onChange={set('contact')} placeholder="e.g. Ramesh Iyer" />
              </Field>
              <Field label="Category *">
                <select value={form.category} onChange={e => set('category')(e.target.value as SupplierCategory)} style={selSt}>
                  {(Object.keys(CATEGORY_CONFIG) as SupplierCategory[]).map(c => (
                    <option key={c} value={c}>{CATEGORY_CONFIG[c].label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Status" span={2}>
                <div style={{ display: 'flex', gap: 8 }}>
                  {(['active', 'inactive'] as const).map(st => (
                    <button key={st} type="button" onClick={() => set('status')(st)} style={{ padding: '7px 18px', borderRadius: 6, cursor: 'pointer', fontSize: 13, fontFamily: 'inherit', fontWeight: 500, border: form.status === st ? '2px solid var(--accent)' : '1px solid var(--border)', background: form.status === st ? '#EEF4FB' : '#FFFFFF', color: form.status === st ? 'var(--accent)' : 'var(--muted-foreground)' }}>
                      {st.charAt(0).toUpperCase() + st.slice(1)}
                    </button>
                  ))}
                </div>
              </Field>
            </div>
          </Section>

          <Section title="Contact Details">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <Field label="Primary Phone *">
                <Input testId="supplier-phone" value={form.phone} onChange={set('phone')} placeholder="+91 98200 00000" />
              </Field>
              <Field label="Alternate Phone">
                <Input value={form.altPhone} onChange={set('altPhone')} placeholder="+91 40 0000 0000" />
              </Field>
              <Field label="Email Address" span={2}>
                <Input value={form.email} onChange={set('email')} placeholder="contact@supplier.com" type="email" />
              </Field>
            </div>
          </Section>

          <Section title="Address">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <Field label="Street Address" span={2}>
                <Input value={form.address} onChange={set('address')} placeholder="Office / Factory / Warehouse address" />
              </Field>
              <Field label="City">
                <Input value={form.city} onChange={set('city')} placeholder="e.g. Hyderabad" />
              </Field>
              <Field label="Pincode">
                <Input value={form.pincode} onChange={set('pincode')} placeholder="e.g. 500001" />
              </Field>
              <Field label="State" span={2}>
                <select value={form.state} onChange={e => set('state')(e.target.value)} style={selSt}>
                  {STATES.map(s => <option key={s}>{s}</option>)}
                </select>
              </Field>
            </div>
          </Section>

          <Section title="GST & Tax Information">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <Field label="GSTIN">
                <Input value={form.gstin} onChange={v => set('gstin')(v.toUpperCase())} placeholder="36AABCH1234X1ZY" />
              </Field>
              <Field label="PAN Number">
                <Input value={form.pan} onChange={v => set('pan')(v.toUpperCase())} placeholder="AABCH1234X" />
              </Field>
            </div>
            {gstinValid !== null && (
              <div style={{ marginTop: 8, padding: '8px 12px', background: gstinValid ? '#F1F5F9' : '#F1F5F9', borderRadius: 6, fontSize: 12.5, color: gstinValid ? '#0F2A44' : '#0F2A44' }}>
                {gstinValid ? '✓ Valid 15-character GSTIN format' : '✕ Invalid GSTIN format (expected e.g. 36AABCH1234X1ZY)'}
              </div>
            )}
          </Section>

          <Section title="Payment Terms & Banking">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <Field label="Credit Limit (₹)">
                <Input value={form.creditLimit} onChange={set('creditLimit')} placeholder="100000" type="number" />
              </Field>
              <Field label="Payment Terms">
                <select value={form.paymentTerms} onChange={e => set('paymentTerms')(e.target.value)} style={selSt}>
                  {PAYMENT_TERMS_OPTIONS.map(t => <option key={t}>{t}</option>)}
                </select>
              </Field>
              <Field label="Bank Name">
                <Input value={form.bankName} onChange={set('bankName')} placeholder="e.g. HDFC Bank" />
              </Field>
              <Field label="Account Number">
                <Input value={form.accountNumber} onChange={set('accountNumber')} placeholder="e.g. 50100123456789" />
              </Field>
              <Field label="IFSC Code" span={2}>
                <Input value={form.ifsc} onChange={v => set('ifsc')(v.toUpperCase())} placeholder="e.g. HDFC0001234" />
              </Field>
            </div>
          </Section>

          <Section title="Notes">
            <textarea value={form.notes} onChange={e => set('notes')(e.target.value)} placeholder="Delivery schedule, quality requirements, special pricing notes..." rows={3} style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 6, outline: 'none', fontSize: 13, fontFamily: 'inherit', color: 'var(--foreground)', resize: 'vertical', boxSizing: 'border-box' }} />
          </Section>
        </div>
      </div>
    </>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary)', marginBottom: 12, paddingBottom: 8, borderBottom: '2px solid var(--border)' }}>{title}</div>
      {children}
    </div>
  )
}

function Field({ label, children, span }: { label: string; children: React.ReactNode; span?: number }) {
  return (
    <div style={{ gridColumn: span === 2 ? '1 / -1' : undefined }}>
      <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--foreground)', marginBottom: 5 }}>{label}</div>
      {children}
    </div>
  )
}

function Input({ value, onChange, placeholder, type = 'text', testId }: { value: string; onChange: (v: string) => void; placeholder?: string; type?: string; testId?: string }) {
  return <input data-testid={testId} value={value} type={type} onChange={e => onChange(e.target.value)} placeholder={placeholder} style={inpSt} />
}

function Btn({ label, onClick, accent, disabled, testId }: { label: string; onClick: () => void; accent?: boolean; disabled?: boolean; testId?: string }) {
  return (
    <button type="button" disabled={disabled} data-testid={testId} onClick={onClick} style={{ padding: '7px 16px', borderRadius: 6, border: accent ? 'none' : '1px solid var(--border)', background: accent ? 'var(--accent)' : '#FFFFFF', color: accent ? '#FFFFFF' : 'var(--foreground)', cursor: disabled ? 'not-allowed' : 'pointer', fontSize: 13, fontFamily: 'inherit', fontWeight: accent ? 600 : 500 }}>
      {label}
    </button>
  )
}

const inpSt: React.CSSProperties = { height: 34, padding: '0 10px', width: '100%', boxSizing: 'border-box', border: '1px solid var(--border)', borderRadius: 6, outline: 'none', fontSize: 13, color: 'var(--foreground)', background: '#FFFFFF', fontFamily: 'inherit' }
const selSt: React.CSSProperties = { height: 34, padding: '0 8px', width: '100%', boxSizing: 'border-box', border: '1px solid var(--border)', borderRadius: 6, outline: 'none', fontSize: 13, color: 'var(--foreground)', background: '#FFFFFF', fontFamily: 'inherit', cursor: 'pointer' }
