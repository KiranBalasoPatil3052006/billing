import React from 'react'

export interface SettingsTabProps {
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
  onLicenseUpdated?: () => void
}

export const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 12px',
  border: '1px solid #E2E8F0',
  borderRadius: 6,
  background: '#FFFFFF',
  fontSize: 14,
  color: '#0F172A',
  outline: 'none',
  boxSizing: 'border-box',
  fontFamily: 'inherit',
}

export const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 13,
  fontWeight: 500,
  color: '#334155',
  marginBottom: 4,
}

export const fieldWrap: React.CSSProperties = { marginBottom: 16 }

export const sectionTitle: React.CSSProperties = {
  fontSize: 16,
  fontWeight: 600,
  color: '#0F172A',
  marginBottom: 16,
  paddingBottom: 8,
  borderBottom: '1px solid #E2E8F0',
}

export const primaryBtn: React.CSSProperties = {
  padding: '9px 20px',
  background: '#0F2A44',
  color: '#FFFFFF',
  border: 'none',
  borderRadius: 6,
  fontSize: 14,
  fontWeight: 500,
  cursor: 'pointer',
  fontFamily: 'inherit',
}

export const secondaryBtn: React.CSSProperties = {
  padding: '8px 16px',
  background: '#FFFFFF',
  color: '#0F2A44',
  border: '1px solid #0F2A44',
  borderRadius: 6,
  fontSize: 13,
  fontWeight: 500,
  cursor: 'pointer',
  fontFamily: 'inherit',
}

export const card: React.CSSProperties = {
  background: '#FFFFFF',
  border: '1px solid #E2E8F0',
  borderRadius: 8,
  padding: 20,
  marginBottom: 20,
}

export const modalOverlayStyle: React.CSSProperties = {
  position: 'fixed',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  background: 'rgba(15, 23, 42, 0.55)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
  padding: 16,
}

export const modalBoxStyle: React.CSSProperties = {
  background: '#FFFFFF',
  borderRadius: 12,
  padding: 24,
  width: '100%',
  maxWidth: 480,
  boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
}

export function Toggle({
  value,
  onChange,
  label,
}: {
  value: boolean
  onChange: (v: boolean) => void
  label?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      aria-label={label}
      onClick={() => onChange(!value)}
      style={{
        width: 40,
        height: 22,
        padding: 0,
        border: 'none',
        borderRadius: 11,
        background: value ? '#1D5FA7' : '#CBD5E1',
        position: 'relative',
        cursor: 'pointer',
        transition: 'background 0.2s',
        flexShrink: 0,
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: 3,
          left: value ? 20 : 3,
          width: 16,
          height: 16,
          borderRadius: '50%',
          background: '#FFFFFF',
          transition: 'left 0.2s',
          boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
        }}
      />
    </button>
  )
}
