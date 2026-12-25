export type PurchaseStatus = 'received' | 'pending' | 'partial' | 'cancelled'

export interface PurchaseItem {
  id: string
  productId?: string
  name: string
  qty: number
  unit: string
  rate: number
  gstPct: number
  amount: number
}

export interface PurchaseOrder {
  id: string
  supplier: string
  supplierGstin: string
  phone: string
  date: string
  expectedDate: string
  status: PurchaseStatus
  items: PurchaseItem[]
  subtotal: number
  gstAmount: number
  discount: number
  total: number
  paid: number
  balance: number
  paymentMode: string
  notes: string
  lifecycle?: 'DRAFT' | 'CONFIRMED' | 'CANCELLED'
  reference?: string
}
