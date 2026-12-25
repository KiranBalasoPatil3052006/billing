import type { ItemCategory, ItemStatus, StockHealth, StockItem } from '../types/inventory'

export interface CategoryConfig {
  label: string
  bg: string
  color: string
  icon: string
}

// Strictly 3-color palette: Primary (#0F2A44), Accent (#1D5FA7), Neutral Slate
export const INVENTORY_CATEGORY_CONFIG: Record<string, CategoryConfig> = {
  gi_pipes: { label: 'GI Pipes', bg: '#EEF4FB', color: '#1D5FA7', icon: '' },
  ms_tubes: { label: 'MS Tubes', bg: '#E8EDF2', color: '#0F2A44', icon: '' },
  pvc_pipes: { label: 'PVC Pipes', bg: '#EEF4FB', color: '#1D5FA7', icon: '' },
  pipes: { label: 'Pipes', bg: '#EEF4FB', color: '#1D5FA7', icon: '' },
  tubes: { label: 'Tubes', bg: '#E8EDF2', color: '#0F2A44', icon: '' },
  fittings: { label: 'Fittings', bg: '#F1F5F9', color: '#334155', icon: '' },
  valves: { label: 'Valves', bg: '#E8EDF2', color: '#0F2A44', icon: '' },
  flanges: { label: 'Flanges', bg: '#F1F5F9', color: '#334155', icon: '' },
  accessories: { label: 'Accessories', bg: '#F1F5F9', color: '#475569', icon: '' },
  hardware: { label: 'Hardware', bg: '#F1F5F9', color: '#334155', icon: '' },
  medicine: { label: 'Medicine', bg: '#EEF4FB', color: '#1D5FA7', icon: '' },
  grocery: { label: 'Grocery', bg: '#F1F5F9', color: '#334155', icon: '' },
  electronics: { label: 'Electronics', bg: '#E8EDF2', color: '#0F2A44', icon: '' },
  clothing: { label: 'Clothing', bg: '#F1F5F9', color: '#475569', icon: '' },
  stationery: { label: 'Stationery', bg: '#F1F5F9', color: '#475569', icon: '' },
  other: { label: 'Other', bg: '#F1F5F9', color: '#475569', icon: '' },
}

export function getCategoryConfig(category: ItemCategory | string | undefined): CategoryConfig {
  const key = String(category || 'other').trim().toLowerCase().replace(/\s+/g, '_')
  if (INVENTORY_CATEGORY_CONFIG[key]) return INVENTORY_CATEGORY_CONFIG[key]
  const label = key
    .split('_')
    .filter(Boolean)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ') || 'Other'
  return { label, bg: '#F1F5F9', color: '#475569', icon: '' }
}

export const INVENTORY_STATUS_CONFIG: Record<string, { label: string; bg: string; color: string }> = {
  active: { label: 'Active', bg: '#E8EDF2', color: '#0F2A44' },
  inactive: { label: 'Inactive', bg: '#F1F5F9', color: '#64748B' },
  discontinued: { label: 'Discontinued', bg: '#0F2A44', color: '#FFFFFF' },
}

export function getInventoryStatusConfig(status: ItemStatus | string | undefined) {
  const key = String(status || 'active').trim().toLowerCase()
  return INVENTORY_STATUS_CONFIG[key] ?? { label: key || 'Unknown', bg: '#F1F5F9', color: '#475569' }
}

export const DEFAULT_ITEM_UNITS = [
  { value: 'pcs', label: 'Pieces (pcs)' },
  { value: 'length', label: 'Length' },
  { value: 'feet', label: 'Feet (ft)' },
  { value: 'meter', label: 'Meter (m)' },
  { value: 'kg', label: 'Kilogram (kg)' },
  { value: 'bundle', label: 'Bundle' },
  { value: 'set', label: 'Set' },
  { value: 'box', label: 'Box' },
  { value: 'pack', label: 'Pack' },
  { value: 'roll', label: 'Roll' },
  { value: 'sheet', label: 'Sheet' },
  { value: 'ltr', label: 'Litre (ltr)' },
] as const

export const DEFAULT_ITEM_CATEGORIES = [
  { value: 'gi_pipes', label: 'GI Pipes' },
  { value: 'ms_tubes', label: 'MS Tubes' },
  { value: 'pvc_pipes', label: 'PVC Pipes' },
  { value: 'fittings', label: 'Fittings' },
  { value: 'valves', label: 'Valves' },
  { value: 'flanges', label: 'Flanges' },
  { value: 'hardware', label: 'Hardware' },
  { value: 'accessories', label: 'Accessories' },
  { value: 'other', label: 'Other' },
] as const

export function getStockHealth(item: StockItem): StockHealth {
  const stock = Number.isFinite(item.stock) ? item.stock : 0
  const minStock = Number.isFinite(item.minStock) ? item.minStock : 0
  const maxStock = Number.isFinite(item.maxStock) ? item.maxStock : 0
  if (stock <= 0) return 'out'
  if (stock < minStock) return 'low'
  if (maxStock > 0 && stock > maxStock * 0.9) return 'excess'
  return 'ok'
}

export const STOCK_HEALTH_LABEL: Record<StockHealth, string> = {
  out: 'Out of Stock',
  low: 'Low Stock',
  ok: 'In Stock',
  excess: 'Overstocked',
}

export const STOCK_HEALTH_COLOR: Record<StockHealth, string> = {
  out: '#0F2A44',
  low: '#1D5FA7',
  ok: '#64748B',
  excess: '#334155',
}
