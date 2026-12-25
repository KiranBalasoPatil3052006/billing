import type { CustomerGroup, CustomerStatus } from '../types/customers'

export const CUSTOMER_GROUP_LABELS: Record<CustomerGroup, string> = {
  retail: 'Retail',
  wholesale: 'Wholesale',
  medical: 'Medical',
  hardware: 'Hardware',
  hospitality: 'Hospitality',
  other: 'Other',
}

export const CUSTOMER_GROUP_COLORS: Record<CustomerGroup, { bg: string; color: string }> = {
  retail: { bg: '#EEF4FB', color: '#1D5FA7' },
  wholesale: { bg: '#E8EDF2', color: '#0F2A44' },
  medical: { bg: '#F1F5F9', color: '#334155' },
  hardware: { bg: '#EEF4FB', color: '#1D5FA7' },
  hospitality: { bg: '#F1F5F9', color: '#334155' },
  other: { bg: '#F1F5F9', color: '#475569' },
}

export const CUSTOMER_STATUS_CONFIG: Record<CustomerStatus, { label: string; bg: string; color: string }> = {
  active: { label: 'Active', bg: '#E8EDF2', color: '#0F2A44' },
  inactive: { label: 'Inactive', bg: '#F1F5F9', color: '#64748B' },
  blocked: { label: 'Blocked', bg: '#0F2A44', color: '#FFFFFF' },
}
