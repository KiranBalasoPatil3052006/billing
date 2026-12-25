export type AccountType = 'asset' | 'liability' | 'equity' | 'income' | 'expense'
export type AccountGroup =
  | 'current_asset'
  | 'fixed_asset'
  | 'bank'
  | 'cash'
  | 'current_liability'
  | 'long_term_liability'
  | 'capital'
  | 'retained_earnings'
  | 'sales'
  | 'other_income'
  | 'cogs'
  | 'operating_expense'
  | 'tax_expense'

export interface Account {
  id: string
  code: string
  name: string
  type: AccountType
  group: AccountGroup
  balance: number
  debit: number
  credit: number
  description?: string
  isParent?: boolean
  parentId?: string
}

export interface JournalEntry {
  id: string
  date: string
  narration: string
  ref: string
  entries: { account: string; debit: number; credit: number }[]
  totalAmount: number
  createdBy: string
}
