import { useState } from 'react'
import { settingsService, type PaymentSettings } from '../../services/settingsService'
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

const MODE_KEYS: Array<{ key: 'enableCash' | 'enableUpi' | 'enableBankTransfer' | 'enableCheque' | 'enableCard'; label: string }> = [
  { key: 'enableCash', label: 'Cash' },
  { key: 'enableUpi', label: 'UPI' },
  { key: 'enableBankTransfer', label: 'Bank Transfer (NEFT / RTGS)' },
  { key: 'enableCheque', label: 'Cheque' },
  { key: 'enableCard', label: 'Card' },
]

export default function PaymentMethodsTab({ onAction }: SettingsTabProps) {
  const [form, setForm] = useState<PaymentSettings>(() => settingsService.getPayments())

  const handleSave = () => {
    try {
      const saved = settingsService.savePayments({
        ...form,
        bankName: form.bankName.trim(),
        accountHolder: form.accountHolder.trim(),
        accountNumber: form.accountNumber.trim(),
        ifsc: form.ifsc.trim().toUpperCase(),
        branch: form.branch.trim(),
        upiId: form.upiId.trim(),
      })
      setForm(saved)
      onAction('Payment settings saved.', 'success')
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Failed to save payment settings.', 'error')
    }
  }

  return (
    <div>
      <div style={sectionTitle}>Payment Methods</div>

      <div style={card}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#0F172A', marginBottom: 14 }}>Accepted Payment Modes</div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {MODE_KEYS.map(({ key, label }) => (
            <div
              key={key}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '10px 0',
                borderBottom: '1px solid #F1F5F9',
              }}
            >
              <span style={{ fontSize: 14, color: '#334155' }}>{label}</span>
              <Toggle label={label} value={form[key]} onChange={v => setForm(p => ({ ...p, [key]: v }))} />
            </div>
          ))}
        </div>
      </div>

      <div style={card}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#0F172A', marginBottom: 14 }}>Business Bank & UPI Details</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 20px' }}>
          <div style={fieldWrap}>
            <label htmlFor="pm-bank" style={labelStyle}>Bank Name</label>
            <input id="pm-bank" style={inputStyle} placeholder="e.g. HDFC Bank" value={form.bankName} onChange={e => setForm(p => ({ ...p, bankName: e.target.value }))} />
          </div>
          <div style={fieldWrap}>
            <label htmlFor="pm-holder" style={labelStyle}>Account Holder</label>
            <input id="pm-holder" style={inputStyle} value={form.accountHolder} onChange={e => setForm(p => ({ ...p, accountHolder: e.target.value }))} />
          </div>
          <div style={fieldWrap}>
            <label htmlFor="pm-acc" style={labelStyle}>Account Number</label>
            <input id="pm-acc" style={inputStyle} placeholder="Enter account number" value={form.accountNumber} onChange={e => setForm(p => ({ ...p, accountNumber: e.target.value }))} />
          </div>
          <div style={fieldWrap}>
            <label htmlFor="pm-ifsc" style={labelStyle}>IFSC Code</label>
            <input id="pm-ifsc" style={{ ...inputStyle, textTransform: 'uppercase' }} placeholder="e.g. HDFC0001234" value={form.ifsc} onChange={e => setForm(p => ({ ...p, ifsc: e.target.value.toUpperCase() }))} />
          </div>
          <div style={fieldWrap}>
            <label htmlFor="pm-branch" style={labelStyle}>Branch</label>
            <input id="pm-branch" style={inputStyle} placeholder="Branch name / city" value={form.branch} onChange={e => setForm(p => ({ ...p, branch: e.target.value }))} />
          </div>
          <div style={fieldWrap}>
            <label htmlFor="pm-upi" style={labelStyle}>Business UPI ID</label>
            <input id="pm-upi" style={inputStyle} placeholder="e.g. business@bank" value={form.upiId} onChange={e => setForm(p => ({ ...p, upiId: e.target.value }))} />
          </div>
        </div>
      </div>

      <button style={primaryBtn} onClick={handleSave}>
        Save Changes
      </button>
    </div>
  )
}
