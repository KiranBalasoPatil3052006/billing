import { useState } from 'react'
import { settingsService, type TaxSettings } from '../../services/settingsService'
import { isValidGstin } from '../../shared/validation'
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

export default function TaxGstTab({ onAction }: SettingsTabProps) {
  const [form, setForm] = useState<TaxSettings>(() => settingsService.getTax())

  const handleSave = () => {
    const cleanGstin = form.gstin.trim().toUpperCase()
    if (cleanGstin && !isValidGstin(cleanGstin)) {
      onAction('Enter a valid 15-character GSTIN.', 'error')
      return
    }
    try {
      const saved = settingsService.saveTax({ ...form, gstin: cleanGstin, stateCode: form.stateCode.trim() })
      setForm(saved)
      onAction('Tax & GST settings saved.', 'success')
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Failed to save tax settings.', 'error')
    }
  }

  return (
    <div>
      <div style={sectionTitle}>Tax & GST</div>

      <div style={card}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#0F172A', marginBottom: 14 }}>GST Registration</div>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0 20px' }}>
          <div style={fieldWrap}>
            <label htmlFor="tax-gstin" style={labelStyle}>Business GSTIN</label>
            <input
              id="tax-gstin"
              style={{ ...inputStyle, letterSpacing: 1, fontFamily: 'monospace', textTransform: 'uppercase' }}
              placeholder="e.g. 36AABCM1234A1Z5"
              maxLength={15}
              value={form.gstin}
              onChange={e => setForm(p => ({ ...p, gstin: e.target.value.toUpperCase() }))}
            />
          </div>
          <div style={fieldWrap}>
            <label htmlFor="tax-state-code" style={labelStyle}>State Code</label>
            <input
              id="tax-state-code"
              style={inputStyle}
              placeholder="e.g. 36"
              maxLength={2}
              value={form.stateCode}
              onChange={e => setForm(p => ({ ...p, stateCode: e.target.value }))}
            />
          </div>
        </div>

        <div style={{ fontSize: 13, fontWeight: 500, color: '#334155', marginBottom: 10 }}>
          GST Registration Type
        </div>
        <div style={{ display: 'flex', gap: 16, marginBottom: 18 }}>
          {(['Regular', 'Composition'] as const).map(t => (
            <label key={t} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer', color: '#334155' }}>
              <input
                type="radio"
                checked={form.gstType === t}
                onChange={() => setForm(p => ({ ...p, gstType: t }))}
                style={{ accentColor: '#0F2A44' }}
              />
              {t}
            </label>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 14, marginBottom: 14, borderBottom: '1px solid #F1F5F9' }}>
          <span style={{ fontSize: 14, color: '#334155' }}>Enable GST on Invoices</span>
          <Toggle label="Enable GST on Invoices" value={form.gstEnabled} onChange={v => setForm(p => ({ ...p, gstEnabled: v }))} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 14, color: '#334155' }}>Enable IGST for Inter-state Supplies</span>
          <Toggle label="Enable IGST" value={form.enableIgst} onChange={v => setForm(p => ({ ...p, enableIgst: v }))} />
        </div>
      </div>

      <div style={card}>
        <div style={fieldWrap}>
          <label htmlFor="tax-default-rate" style={labelStyle}>Default GST Rate for New Line Items</label>
          <select
            id="tax-default-rate"
            style={{ ...inputStyle, maxWidth: 200 }}
            value={form.defaultRate}
            onChange={e => setForm(p => ({ ...p, defaultRate: Number(e.target.value) }))}
          >
            {[0, 5, 12, 18, 28].map(r => (
              <option key={r} value={r}>{r}%</option>
            ))}
          </select>
        </div>
      </div>

      <button style={primaryBtn} onClick={handleSave}>
        Save Changes
      </button>
    </div>
  )
}
