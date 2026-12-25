export type CustomerGroup = 'retail' | 'wholesale' | 'medical' | 'hardware' | 'hospitality' | 'other'
export type CustomerStatus = 'active' | 'inactive' | 'blocked'

export interface Transaction {
  id: string
  date: string
  type: 'invoice' | 'payment' | 'credit'
  ref: string
  amount: number
  balance: number
}

export interface Customer {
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
  group: CustomerGroup
  status: CustomerStatus
  creditLimit: number
  outstanding: number
  totalBusiness: number
  since: string
  lastTransaction: string
  transactions: Transaction[]
  notes?: string
}
