import { useEffect, useState } from 'react'
import type { Customer, CustomerGroup } from '../../types/customers'
import { CUSTOMER_GROUP_LABELS as GROUP_LABELS } from '../../constants/customers'
import { isValidEmail, isValidGstin } from '../../shared/validation'

interface Props {
  editCustomer?: Customer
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

export default function AddCustomerDrawer({ editCustomer, onClose, onError, onSave }: Props) {
  const isEditing = Boolean(editCustomer)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    name: editCustomer?.name ?? '',
    contact: editCustomer?.contact ?? '',
    phone: editCustomer?.phone ?? '',
    altPhone: editCustomer?.altPhone ?? '',
    email: editCustomer?.email ?? '',
    address: editCustomer?.address ?? '',
    city: editCustomer?.city ?? '',
    state: editCustomer?.state || 'Telangana',
    pincode: editCustomer?.pincode ?? '',
    gstin: editCustomer?.gstin ?? '',
    pan: editCustomer?.pan ?? '',
    group: (editCustomer?.group ?? 'retail') as CustomerGroup,
    creditLimit: editCustomer ? String(editCustomer.creditLimit) : '50000',
    notes: editCustomer?.notes ?? '',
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
    if (!form.name.trim()) return onError?.('Customer name is required.')
    if (!form.phone.trim()) return onError?.('Customer phone is required.')
    if (form.email.trim() && !isValidEmail(form.email)) return onError?.('Enter a valid email address.')
    if (form.gstin.trim() && !isValidGstin(form.gstin)) return onError?.('Enter a valid 15-character GSTIN.')
    const limit = Number(form.creditLimit || 0)
    if (!Number.isFinite(limit) || limit < 0) return onError?.('Credit limit cannot be negative.')

    setSaving(true)
    try {
      await onSave(`Customer "${form.name.trim()}" added successfully`, {
        ...form,
        name: form.name.trim(),
        contact: form.contact.trim() || form.name.trim(),
        phone: form.phone.trim(),
        gstin: form.gstin.trim().toUpperCase(),
        pan: form.pan.trim().toUpperCase(),
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 100 }} />
      <div role="dialog" aria-modal="true" data-testid="customer-drawer" style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: 680, maxWidth: '96vw', background: '#FFFFFF', zIndex: 101, display: 'flex', flexDirection: 'column', boxShadow: '-8px 0 32px rgba(0,0,0,0.12)' }}>
        <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
          <div>
            <div data-testid="customer-drawer-title" style={{ fontSize: 17, fontWeight: 700, color: 'var(--foreground)' }}>
              {isEditing ? `Edit Customer — ${editCustomer?.id}` : 'Add New Customer'}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 1 }}>Fill in customer details to save account</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Btn label="Cancel" onClick={onClose} />
            <Btn label={saving ? 'Saving…' : isEditing ? 'Update Customer' : 'Save Customer'} disabled={saving} onClick={() => void handleSave()} accent testId="customer-save" />
            <button aria-label="Close customer drawer" onClick={onClose} style={{ width: 32, height: 32, borderRadius: 6, border: '1px solid var(--border)', background: 'transparent', cursor: 'pointer', fontSize: 17, color: 'var(--muted-foreground)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>×</button>
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '24px', display: 'flex', flexDirection: 'column', gap: 24 }}>
          <Section title="Basic Information">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <Field label="Business / Customer Name *" span={2}>
                <Input testId="customer-name" value={form.name} onChange={set('name')} placeholder="e.g. Sri Sai Constructions" />
              </Field>
              <Field label="Contact Person *">
                <Input testId="customer-contact" value={form.contact} onChange={set('contact')} placeholder="e.g. Ramesh Reddy" />
              </Field>
              <Field label="Customer Group">
                <select value={form.group} onChange={e => set('group')(e.target.value as CustomerGroup)} style={selSt}>
                  {(Object.keys(GROUP_LABELS) as CustomerGroup[]).map(g => (
                    <option key={g} value={g}>{GROUP_LABELS[g]}</option>
                  ))}
                </select>
              </Field>
            </div>
          </Section>

          <Section title="Contact Details">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <Field label="Primary Phone *">
                <Input testId="customer-phone" value={form.phone} onChange={set('phone')} placeholder="+91 98200 00000" />
              </Field>
              <Field label="Alternate Phone">
                <Input value={form.altPhone} onChange={set('altPhone')} placeholder="+91 40 0000 0000" />
              </Field>
              <Field label="Email Address" span={2}>
                <Input value={form.email} onChange={set('email')} placeholder="customer@business.com" type="email" />
              </Field>
            </div>
          </Section>

          <Section title="Address">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <Field label="Street Address" span={2}>
                <Input value={form.address} onChange={set('address')} placeholder="Shop / Office / Plot number, Street name" />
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
                <Input value={form.gstin} onChange={v => set('gstin')(v.toUpperCase())} placeholder="36AABCM1234F1Z5" />
              </Field>
              <Field label="PAN Number">
                <Input value={form.pan} onChange={v => set('pan')(v.toUpperCase())} placeholder="AABCM1234F" />
              </Field>
            </div>
            {gstinValid !== null && (
              <div style={{ marginTop: 8, padding: '8px 12px', background: gstinValid ? '#F1F5F9' : '#F1F5F9', borderRadius: 6, fontSize: 12.5, color: gstinValid ? '#0F2A44' : '#0F2A44' }}>
                {gstinValid ? '✓ Valid 15-character GSTIN format' : '✕ Invalid GSTIN format (expected e.g. 36AABCM1234F1Z5)'}
              </div>
            )}
          </Section>

          <Section title="Credit Settings">
            <Field label="Credit Limit (₹)">
              <Input value={form.creditLimit} onChange={set('creditLimit')} placeholder="50000" type="number" />
            </Field>
          </Section>

          <Section title="Notes">
            <textarea value={form.notes} onChange={e => set('notes')(e.target.value)} placeholder="Any special instructions, payment terms, or notes about this customer..." rows={3} style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 6, outline: 'none', fontSize: 13, fontFamily: 'inherit', color: 'var(--foreground)', resize: 'vertical', boxSizing: 'border-box' }} />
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
    <button type="button" disabled={disabled} data-testid={testId} onClick={onClick} style={{ padding: '7px 16px', borderRadius: 6, border: accent ? 'none' : '1px solid var(--border)', background: accent ? 'var(--accent)' : '#FFFFFF', color: accent ? '#FFFFFF' : 'var(--secondary-foreground)', cursor: disabled ? 'not-allowed' : 'pointer', fontSize: 13, fontFamily: 'inherit', fontWeight: accent ? 600 : 500 }}>
      {label}
    </button>
  )
}

const inpSt: React.CSSProperties = { height: 34, padding: '0 10px', width: '100%', boxSizing: 'border-box', border: '1px solid var(--border)', borderRadius: 6, outline: 'none', fontSize: 13, color: 'var(--foreground)', background: '#FFFFFF', fontFamily: 'inherit' }
const selSt: React.CSSProperties = { height: 34, padding: '0 8px', width: '100%', boxSizing: 'border-box', border: '1px solid var(--border)', borderRadius: 6, outline: 'none', fontSize: 13, color: 'var(--foreground)', background: '#FFFFFF', fontFamily: 'inherit', cursor: 'pointer' }
