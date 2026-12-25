import { useState } from 'react'
import { settingsService, type InvoiceSettings } from '../../services/settingsService'
import {
  card,
  fieldWrap,
  inputStyle,
  labelStyle,
  primaryBtn,
  sectionTitle,
  Toggle,
  type SettingsTabProps,
} from './settingsStyles'

export default function InvoiceSettingsTab({ onAction }: SettingsTabProps) {
  const [form, setForm] = useState<InvoiceSettings>(() => settingsService.getInvoice())

  const handleSave = () => {
    if (!form.prefix.trim()) {
      onAction('Invoice prefix is required.', 'error')
      return
    }
    const nextNum = Math.floor(Number(form.nextNumber))
    const dueDays = Math.floor(Number(form.dueDays))
    if (!Number.isFinite(nextNum) || nextNum < 1) {
      onAction('Starting invoice number must be at least 1.', 'error')
      return
    }
    if (!Number.isFinite(dueDays) || dueDays < 0 || dueDays > 365) {
      onAction('Default due days must be between 0 and 365.', 'error')
      return
    }
    try {
      const saved = settingsService.saveInvoice({
        ...form,
        prefix: form.prefix.trim(),
        nextNumber: nextNum,
        dueDays,
      })
      setForm(saved)
      onAction('Invoice settings saved.', 'success')
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Failed to save invoice settings.', 'error')
    }
  }

  return (
    <div>
      <div style={sectionTitle}>Invoice Settings</div>

      <div style={card}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#0F172A', marginBottom: 14 }}>Invoice Numbering</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 20px' }}>
          <div style={fieldWrap}>
            <label htmlFor="inv-prefix" style={labelStyle}>Invoice Prefix</label>
            <input id="inv-prefix" style={inputStyle} value={form.prefix} onChange={e => setForm(p => ({ ...p, prefix: e.target.value }))} />
          </div>
          <div style={fieldWrap}>
            <label htmlFor="inv-next" style={labelStyle}>Starting Number</label>
            <input id="inv-next" type="number" min={1} style={inputStyle} value={form.nextNumber} onChange={e => setForm(p => ({ ...p, nextNumber: Number(e.target.value) }))} />
          </div>
        </div>
        <div style={{ fontSize: 13, color: '#64748B' }}>
          Next configured format:{' '}
          <span style={{ fontWeight: 600, color: '#0F2A44' }}>
            {form.prefix}{form.nextNumber}
          </span>
        </div>
      </div>

      <div style={card}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 20px' }}>
          <div style={fieldWrap}>
            <label htmlFor="inv-due" style={labelStyle}>Default Due Days</label>
            <input id="inv-due" type="number" min={0} max={365} style={inputStyle} value={form.dueDays} onChange={e => setForm(p => ({ ...p, dueDays: Number(e.target.value) }))} />
          </div>
          <div style={fieldWrap}>
            <label htmlFor="inv-notes" style={labelStyle}>Default Invoice Notes</label>
            <input id="inv-notes" style={inputStyle} value={form.defaultNotes} onChange={e => setForm(p => ({ ...p, defaultNotes: e.target.value }))} />
          </div>
        </div>
        <div style={fieldWrap}>
          <label htmlFor="inv-terms" style={labelStyle}>Terms & Conditions</label>
          <textarea
            id="inv-terms"
            style={{ ...inputStyle, height: 80, resize: 'vertical' }}
            value={form.terms}
            onChange={e => setForm(p => ({ ...p, terms: e.target.value }))}
          />
        </div>
      </div>

      <div style={card}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#0F172A', marginBottom: 14 }}>Display Options</div>
        {([
          { key: 'showBankDetails' as const, label: 'Show Bank Details on Invoice' },
          { key: 'showLogo' as const, label: 'Show Company Logo' },
          { key: 'showSignature' as const, label: 'Show Authorised Signature Block' },
        ]).map(({ key, label }) => (
          <div
            key={key}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingBottom: 14,
              marginBottom: 14,
              borderBottom: '1px solid #F1F5F9',
            }}
          >
            <span style={{ fontSize: 14, color: '#334155' }}>{label}</span>
            <Toggle label={label} value={form[key]} onChange={v => setForm(p => ({ ...p, [key]: v }))} />
          </div>
        ))}
      </div>

      <button style={primaryBtn} onClick={handleSave}>
        Save Changes
      </button>
    </div>
  )
}
