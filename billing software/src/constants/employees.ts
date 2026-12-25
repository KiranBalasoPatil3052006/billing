import type { Department, EmployeeStatus } from '../types/employees'

export const EMPLOYEE_DEPT_CONFIG: Record<Department, { label: string; color: string; bg: string; icon: string }> = {
  sales: { label: 'Sales', color: '#1D5FA7', bg: '#EEF4FB', icon: '' },
  accounts: { label: 'Accounts', color: '#0F2A44', bg: '#E8EDF2', icon: '' },
  warehouse: { label: 'Warehouse', color: '#334155', bg: '#F1F5F9', icon: '' },
  delivery: { label: 'Delivery', color: '#1D5FA7', bg: '#EEF4FB', icon: '' },
  management: { label: 'Management', color: '#0F2A44', bg: '#E8EDF2', icon: '' },
  support: { label: 'Support', color: '#475569', bg: '#F1F5F9', icon: '' },
}

export const EMPLOYEE_STATUS_CONFIG: Record<EmployeeStatus, { label: string; color: string; bg: string }> = {
  active: { label: 'Active', color: '#0F2A44', bg: '#E8EDF2' },
  inactive: { label: 'Inactive', color: '#64748B', bg: '#F1F5F9' },
  on_leave: { label: 'On Leave', color: '#1D5FA7', bg: '#EEF4FB' },
}

export function getInitials(name: string): string {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'NA'
  return parts.slice(0, 2).map(n => n[0]).join('').toUpperCase()
}

export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0
  return '₹' + safe.toLocaleString('en-IN')
}
