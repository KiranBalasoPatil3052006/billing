import type { Payment } from '../domain/types'

export type InvoiceStatus = 'paid' | 'pending' | 'overdue' | 'partial' | 'draft' | 'cancelled'

export interface InvoiceItem {
  id: string
  productId?: string
  description: string
  qty: number
  unit: string
  rate: number
  gstPct: number
  amount: number
}

export interface Invoice {
  id: string
  customer: string
  customerId?: string
  phone: string
  address: string
  gstin: string
  date: string
  dueDate: string
  status: InvoiceStatus
  items: InvoiceItem[]
  subtotal: number
  gstAmount: number
  discount: number
  total: number
  paid: number
  balance: number
  notes: string
  paymentMode: string
  payments?: Payment[]
}
