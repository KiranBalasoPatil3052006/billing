export type ItemCategory =
  | 'gi_pipes'
  | 'ms_tubes'
  | 'pvc_pipes'
  | 'pipes'
  | 'tubes'
  | 'fittings'
  | 'valves'
  | 'flanges'
  | 'accessories'
  | 'hardware'
  | 'medicine'
  | 'grocery'
  | 'electronics'
  | 'clothing'
  | 'stationery'
  | 'other'
  | (string & {})

export type ItemUnit =
  | 'pcs'
  | 'length'
  | 'feet'
  | 'meter'
  | 'metres'
  | 'kg'
  | 'bundle'
  | 'set'
  | 'box'
  | 'pack'
  | 'roll'
  | 'sheet'
  | 'ltr'
  | 'strips'
  | 'bags'
  | 'dozen'
  | (string & {})

export type ItemStatus = 'active' | 'inactive' | 'discontinued'

export interface StockItem {
  id: string
  name: string
  category: ItemCategory
  sku: string
  brand: string
  unit: ItemUnit
  purchaseRate: number
  sellingRate: number
  mrp: number
  gstPct: number
  stock: number
  minStock: number
  maxStock: number
  location: string
  lastUpdated: string
  supplier: string
  status: ItemStatus
  description?: string
}

export type StockHealth = 'out' | 'low' | 'ok' | 'excess'

export interface StockMovement {
  date: string
  type: 'purchase' | 'sale' | 'adjustment' | 'return' | 'damage'
  qtyIn: number
  qtyOut: number
  balance: number
  note: string
}
