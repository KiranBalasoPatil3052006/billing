export type SupplierCategory = 'fmcg' | 'pharma' | 'hardware' | 'electronics' | 'food' | 'other'

export interface SupplierTransaction {
  id: string
  date: string
  type: 'purchase' | 'payment'
  ref: string
  amount: number
  balance: number
}

export interface Supplier {
  id: string
  name: string
  contact: string
  phone: string
  altPhone?: string
  email?: string
  address: string
  city: string
  state: string
  pincode: string
  gstin?: string
  pan?: string
  category: SupplierCategory
  status: 'active' | 'inactive' | 'blocked'
  creditLimit: number
  outstanding: number
  totalPurchases: number
  since: string
  lastTransaction: string
  paymentTerms: string
  transactions: SupplierTransaction[]
  notes?: string
  bankName?: string
  accountNumber?: string
  ifsc?: string
  upiId?: string
}
