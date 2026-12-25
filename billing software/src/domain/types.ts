export type EntityId = string

export type InvoiceLifecycle = 'DRAFT' | 'CONFIRMED' | 'PAID' | 'PARTIALLY_PAID' | 'CREDIT' | 'CANCELLED'
export type PurchaseLifecycle = 'DRAFT' | 'CONFIRMED' | 'CANCELLED'
export type PaymentStatus = 'pending' | 'paid' | 'partial' | 'overdue' | 'draft' | 'cancelled'

export interface ProductCategory {
  id: EntityId
  name: string
}

export interface Product {
  id: EntityId
  name: string
  sku: string
  categoryId?: EntityId
  unit: string
  sellingRate: number
  gstRate: number
  stock: number
}

export interface CustomerRecord {
  id: EntityId
  name: string
  phone?: string
  address?: string
  gstin?: string
}

export interface TaxGST {
  rate: number
  amount: number
}

export interface Payment {
  id: EntityId
  invoiceId: EntityId
  amount: number
  mode: PaymentMode
  date: string
}

export interface StockMovementRecord {
  id: EntityId
  productId: EntityId
  quantity: number
  type: 'purchase' | 'sale' | 'adjustment' | 'return'
  reference?: string
  date: string
  reason?: string
}

export interface BillingInvoiceItem {
  id: EntityId
  productId?: EntityId
  description: string
  quantity: number
  unit: string
  rate: number
  gstRate: number
  amount: number
}

export interface BillingInvoice {
  id: EntityId
  customer: CustomerRecord
  date: string
  dueDate?: string
  items: BillingInvoiceItem[]
  discount: number
  tax: TaxGST
  total: number
  amountPaid: number
  balanceDue: number
  lifecycle: InvoiceLifecycle
  payments: Payment[]
}

export type PaymentMode = 'Cash' | 'UPI' | 'NEFT' | 'RTGS' | 'Cheque' | 'Card' | 'Credit'

export interface CalculableLine {
  quantity: number
  rate: number
  taxRate: number
}

export interface InvoiceLineInput {
  id: EntityId
  productId?: EntityId
  description: string
  qty: string
  unit: string
  rate: string
  gstPct: string
}

export interface PurchaseLineInput {
  id: EntityId
  name: string
  qty: string
  unit: string
  rate: string
  gstPct: string
}

export interface InvoiceTotals {
  subtotal: number
  taxTotal: number
  discount: number
  total: number
}

export interface StockAdjustment {
  type: 'add' | 'remove' | 'set'
  quantity: number
  currentStock?: number
  reason?: string
  reference?: string
}

export interface StockCalculation {
  resultingStock: number
  delta: number
}
