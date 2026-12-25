import React, { useState } from 'react'
import { BrandMark } from '../ui/Icons'
import { settingsService, type CompanySettings } from '../../services/settingsService'
import { isValidEmail, isValidGstin } from '../../shared/validation'
import {
  card,
  fieldWrap,
  inputStyle,
  labelStyle,
  primaryBtn,
  sectionTitle,
  type SettingsTabProps,
} from './settingsStyles'

const BUSINESS_TYPES = ['Pipes & Tubes Trading', 'Wholesale', 'Retail', 'Hardware', 'Industrial Supplies', 'Other']

export default function CompanyProfileTab({ onAction }: SettingsTabProps) {
  const [form, setForm] = useState<CompanySettings>(() => settingsService.getCompany())

  const set = (k: keyof CompanySettings) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(p => ({ ...p, [k]: e.target.value }))

  const handleSave = () => {
    if (!form.name.trim()) {
      onAction('Company name is required.', 'error')
      return
    }
    if (form.email.trim() && !isValidEmail(form.email.trim())) {
      onAction('Enter a valid email address.', 'error')
      return
    }
    if (form.gstin.trim() && !isValidGstin(form.gstin.trim())) {
      onAction('Enter a valid 15-character GSTIN.', 'error')
      return
    }
    try {
      const saved = settingsService.saveCompany({
        ...form,
        name: form.name.trim(),
        gstin: form.gstin.trim().toUpperCase(),
        pan: form.pan.trim().toUpperCase(),
        email: form.email.trim(),
      })
      setForm(saved)
      onAction('Company profile saved successfully.', 'success')
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Failed to save company profile.', 'error')
    }
  }

  return (
    <div>
      <div style={sectionTitle}>Company Profile</div>
      <div style={{ ...card, display: 'flex', alignItems: 'center', gap: 16 }}>
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 10,
            background: 'var(--primary)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <BrandMark size={26} />
        </div>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--primary)', marginBottom: 2 }}>
            Company Brand Mark
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--muted-foreground)' }}>
            A clean monochrome mark is used across the sidebar, login screen, and system settings for crisp readability.
          </div>
        </div>
      </div>

      <div style={card}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 20px' }}>
          <div style={fieldWrap}>
            <label htmlFor="cp-name" style={labelStyle}>Company Name *</label>
            <input id="cp-name" style={inputStyle} value={form.name} onChange={set('name')} />
          </div>
          <div style={fieldWrap}>
            <label htmlFor="cp-type" style={labelStyle}>Business Type</label>
            <select id="cp-type" style={inputStyle} value={form.businessType} onChange={set('businessType')}>
              {!BUSINESS_TYPES.includes(form.businessType) && form.businessType && (
                <option value={form.businessType}>{form.businessType}</option>
              )}
              {BUSINESS_TYPES.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div style={fieldWrap}>
            <label htmlFor="cp-owner" style={labelStyle}>Owner Name</label>
            <input id="cp-owner" style={inputStyle} value={form.ownerName} onChange={set('ownerName')} placeholder="Proprietor / Director name" />
          </div>
          <div style={fieldWrap}>
            <label htmlFor="cp-phone" style={labelStyle}>Phone</label>
            <input id="cp-phone" style={inputStyle} value={form.phone} onChange={set('phone')} placeholder="Primary phone number" />
          </div>
          <div style={fieldWrap}>
            <label htmlFor="cp-alt" style={labelStyle}>Alternate Phone</label>
            <input id="cp-alt" style={inputStyle} value={form.altPhone} onChange={set('altPhone')} placeholder="Optional" />
          </div>
          <div style={fieldWrap}>
            <label htmlFor="cp-email" style={labelStyle}>Email</label>
            <input id="cp-email" type="email" style={inputStyle} value={form.email} onChange={set('email')} placeholder="info@company.com" />
          </div>
          <div style={{ ...fieldWrap, gridColumn: '1 / -1' }}>
            <label htmlFor="cp-address" style={labelStyle}>Address</label>
            <input id="cp-address" style={inputStyle} value={form.address} onChange={set('address')} placeholder="Street address / industrial area" />
          </div>
          <div style={fieldWrap}>
            <label htmlFor="cp-city" style={labelStyle}>City</label>
            <input id="cp-city" style={inputStyle} value={form.city} onChange={set('city')} />
          </div>
          <div style={fieldWrap}>
            <label htmlFor="cp-state" style={labelStyle}>State</label>
            <input id="cp-state" style={inputStyle} value={form.state} onChange={set('state')} />
          </div>
          <div style={fieldWrap}>
            <label htmlFor="cp-pincode" style={labelStyle}>Pincode</label>
            <input id="cp-pincode" style={inputStyle} value={form.pincode} onChange={set('pincode')} />
          </div>
          <div style={fieldWrap}>
            <label htmlFor="cp-website" style={labelStyle}>Website</label>
            <input id="cp-website" style={inputStyle} value={form.website} onChange={set('website')} placeholder="https://" />
          </div>
          <div style={fieldWrap}>
            <label htmlFor="cp-gstin" style={labelStyle}>GSTIN</label>
            <input id="cp-gstin" style={{ ...inputStyle, textTransform: 'uppercase' }} value={form.gstin} onChange={set('gstin')} placeholder="15-character GSTIN" maxLength={15} />
          </div>
          <div style={fieldWrap}>
            <label htmlFor="cp-pan" style={labelStyle}>PAN</label>
            <input id="cp-pan" style={{ ...inputStyle, textTransform: 'uppercase' }} value={form.pan} onChange={set('pan')} placeholder="10-character PAN" maxLength={10} />
          </div>
        </div>
        <button style={primaryBtn} onClick={handleSave}>
          Save Changes
        </button>
      </div>
    </div>
  )
}
