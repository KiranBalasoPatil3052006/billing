import type React from 'react'

export type ActionCallback = (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void

export const C = {
  bg: '#F6F8FA',
  fg: '#0F172A',
  primary: '#0F2A44',
  accent: '#1D5FA7',
  border: '#E2E8F0',
  muted: '#F1F5F9',
  mutedFg: '#64748B',
  success: '#1D5FA7',
  warning: '#1D5FA7',
  danger: '#0F2A44',
}

export const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 12px',
  border: `1px solid ${C.border}`,
  borderRadius: 6,
  background: '#FFFFFF',
  fontSize: 14,
  color: C.fg,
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

export const fieldWrap: React.CSSProperties = { marginBottom: 14 }

export const primaryBtn: React.CSSProperties = {
  padding: '10px 22px',
  background: C.accent,
  color: '#FFFFFF',
  border: 'none',
  borderRadius: 6,
  fontSize: 14,
  fontWeight: 500,
  cursor: 'pointer',
  fontFamily: 'inherit',
}

export const ghostBtn: React.CSSProperties = {
  padding: '10px 20px',
  background: 'transparent',
  color: C.mutedFg,
  border: `1px solid ${C.border}`,
  borderRadius: 6,
  fontSize: 14,
  fontWeight: 500,
  cursor: 'pointer',
  fontFamily: 'inherit',
}
