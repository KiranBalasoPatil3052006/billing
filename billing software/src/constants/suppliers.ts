import type { SupplierCategory } from '../types/suppliers'

export const SUPPLIER_CATEGORY_CONFIG: Record<SupplierCategory, { label: string; bg: string; color: string }> = {
  fmcg: { label: 'FMCG', bg: '#EEF4FB', color: '#1D5FA7' },
  pharma: { label: 'Pharma', bg: '#F1F5F9', color: '#334155' },
  hardware: { label: 'Hardware', bg: '#E8EDF2', color: '#0F2A44' },
  electronics: { label: 'Electronics', bg: '#EEF4FB', color: '#1D5FA7' },
  food: { label: 'Food', bg: '#F1F5F9', color: '#334155' },
  other: { label: 'Other', bg: '#F1F5F9', color: '#475569' },
}

export const SUPPLIER_STATUS_CONFIG: Record<'active' | 'inactive' | 'blocked', { label: string; bg: string; color: string }> = {
  active: { label: 'Active', bg: '#E8EDF2', color: '#0F2A44' },
  inactive: { label: 'Inactive', bg: '#F1F5F9', color: '#64748B' },
  blocked: { label: 'Blocked', bg: '#0F2A44', color: '#FFFFFF' },
}
