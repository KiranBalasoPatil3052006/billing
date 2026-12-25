import type { Account, AccountGroup, AccountType } from '../types/accounts'

export const ACCOUNTS: Account[] = [
  // Assets
  { id: 'A001', code: '1001', name: 'Cash in Hand', type: 'asset', group: 'cash', balance: 0, debit: 0, credit: 0, description: 'Physical cash at business premises' },
  { id: 'A002', code: '1002', name: 'HDFC Bank - Current A/c', type: 'asset', group: 'bank', balance: 0, debit: 0, credit: 0, description: 'Primary current account' },
  { id: 'A003', code: '1003', name: 'ICICI Bank - Savings A/c', type: 'asset', group: 'bank', balance: 0, debit: 0, credit: 0 },
  { id: 'A004', code: '1010', name: 'Sundry Debtors', type: 'asset', group: 'current_asset', balance: 0, debit: 0, credit: 0, description: 'Customers who owe money' },
  { id: 'A005', code: '1011', name: 'Stock / Inventory', type: 'asset', group: 'current_asset', balance: 0, debit: 0, credit: 0 },
  { id: 'A006', code: '1012', name: 'Advance to Suppliers', type: 'asset', group: 'current_asset', balance: 0, debit: 0, credit: 0 },
  { id: 'A007', code: '1020', name: 'GST Input Credit', type: 'asset', group: 'current_asset', balance: 0, debit: 0, credit: 0 },
  { id: 'A008', code: '1030', name: 'TDS Receivable', type: 'asset', group: 'current_asset', balance: 0, debit: 0, credit: 0 },
  { id: 'A009', code: '1100', name: 'Furniture & Fixtures', type: 'asset', group: 'fixed_asset', balance: 0, debit: 0, credit: 0 },
  { id: 'A010', code: '1101', name: 'Computer & Equipment', type: 'asset', group: 'fixed_asset', balance: 0, debit: 0, credit: 0 },
  { id: 'A011', code: '1102', name: 'Vehicle', type: 'asset', group: 'fixed_asset', balance: 0, debit: 0, credit: 0 },

  // Liabilities
  { id: 'L001', code: '2001', name: 'Sundry Creditors', type: 'liability', group: 'current_liability', balance: 0, debit: 0, credit: 0, description: 'Suppliers to whom money is owed' },
  { id: 'L002', code: '2002', name: 'GST Payable (CGST)', type: 'liability', group: 'current_liability', balance: 0, debit: 0, credit: 0 },
  { id: 'L003', code: '2003', name: 'GST Payable (SGST)', type: 'liability', group: 'current_liability', balance: 0, debit: 0, credit: 0 },
  { id: 'L008', code: '2006', name: 'GST Payable (IGST)', type: 'liability', group: 'current_liability', balance: 0, debit: 0, credit: 0 },
  { id: 'L004', code: '2004', name: 'TDS Payable', type: 'liability', group: 'current_liability', balance: 0, debit: 0, credit: 0 },
  { id: 'L005', code: '2005', name: 'Salary Payable', type: 'liability', group: 'current_liability', balance: 0, debit: 0, credit: 0 },
  { id: 'L006', code: '2010', name: 'Customer Advances', type: 'liability', group: 'current_liability', balance: 0, debit: 0, credit: 0 },
  { id: 'L007', code: '2100', name: 'HDFC Bank Loan', type: 'liability', group: 'long_term_liability', balance: 0, debit: 0, credit: 0 },

  // Equity
  { id: 'E001', code: '3001', name: "Owner's Capital", type: 'equity', group: 'capital', balance: 0, debit: 0, credit: 0 },
  { id: 'E002', code: '3002', name: 'Retained Earnings', type: 'equity', group: 'retained_earnings', balance: 0, debit: 0, credit: 0 },
  { id: 'E003', code: '3003', name: 'Current Year Profit', type: 'equity', group: 'retained_earnings', balance: 0, debit: 0, credit: 0 },

  // Income
  { id: 'I001', code: '4001', name: 'Sales Revenue', type: 'income', group: 'sales', balance: 0, debit: 0, credit: 0, description: 'All product sales' },
  { id: 'I002', code: '4002', name: 'Service Income', type: 'income', group: 'sales', balance: 0, debit: 0, credit: 0 },
  { id: 'I003', code: '4010', name: 'Interest Income', type: 'income', group: 'other_income', balance: 0, debit: 0, credit: 0 },
  { id: 'I004', code: '4011', name: 'Discount Received', type: 'income', group: 'other_income', balance: 0, debit: 0, credit: 0 },

  // Expenses
  { id: 'X001', code: '5001', name: 'Cost of Goods Sold', type: 'expense', group: 'cogs', balance: 0, debit: 0, credit: 0 },
  { id: 'X002', code: '5002', name: 'Purchase Returns', type: 'expense', group: 'cogs', balance: 0, debit: 0, credit: 0 },
  { id: 'X003', code: '5010', name: 'Salaries & Wages', type: 'expense', group: 'operating_expense', balance: 0, debit: 0, credit: 0 },
  { id: 'X004', code: '5011', name: 'Shop Rent', type: 'expense', group: 'operating_expense', balance: 0, debit: 0, credit: 0 },
  { id: 'X005', code: '5012', name: 'Electricity Charges', type: 'expense', group: 'operating_expense', balance: 0, debit: 0, credit: 0 },
  { id: 'X006', code: '5013', name: 'Telephone & Internet', type: 'expense', group: 'operating_expense', balance: 0, debit: 0, credit: 0 },
  { id: 'X007', code: '5014', name: 'Transport & Delivery', type: 'expense', group: 'operating_expense', balance: 0, debit: 0, credit: 0 },
  { id: 'X008', code: '5015', name: 'Advertising & Marketing', type: 'expense', group: 'operating_expense', balance: 0, debit: 0, credit: 0 },
  { id: 'X009', code: '5016', name: 'Stationery & Printing', type: 'expense', group: 'operating_expense', balance: 0, debit: 0, credit: 0 },
  { id: 'X010', code: '5017', name: 'Bank Charges', type: 'expense', group: 'operating_expense', balance: 0, debit: 0, credit: 0 },
  { id: 'X011', code: '5018', name: 'Depreciation', type: 'expense', group: 'operating_expense', balance: 0, debit: 0, credit: 0 },
  { id: 'X012', code: '5019', name: 'Miscellaneous Expenses', type: 'expense', group: 'operating_expense', balance: 0, debit: 0, credit: 0 },
  { id: 'X013', code: '5020', name: 'Loan Interest', type: 'expense', group: 'operating_expense', balance: 0, debit: 0, credit: 0 },
  { id: 'X014', code: '5030', name: 'Income Tax Provision', type: 'expense', group: 'tax_expense', balance: 0, debit: 0, credit: 0 },
]

export const GROUP_LABELS: Record<AccountGroup, string> = {
  cash: 'Cash',
  bank: 'Bank Accounts',
  current_asset: 'Current Assets',
  fixed_asset: 'Fixed Assets',
  current_liability: 'Current Liabilities',
  long_term_liability: 'Long-term Liabilities',
  capital: 'Capital',
  retained_earnings: 'Reserves & Surplus',
  sales: 'Sales',
  other_income: 'Other Income',
  cogs: 'Cost of Goods',
  operating_expense: 'Operating Expenses',
  tax_expense: 'Tax',
}

export const TYPE_CONFIG: Record<AccountType, { label: string; color: string; bg: string }> = {
  asset: { label: 'Asset', color: '#1D5FA7', bg: '#EEF4FB' },
  liability: { label: 'Liability', color: '#0F2A44', bg: '#E8EDF2' },
  equity: { label: 'Equity', color: '#0F2A44', bg: '#F1F5F9' },
  income: { label: 'Income', color: '#1D5FA7', bg: '#EEF4FB' },
  expense: { label: 'Expense', color: '#334155', bg: '#F1F5F9' },
}

export const PL_MONTHS = ['Apr', 'May', 'Jun', 'Jul']
