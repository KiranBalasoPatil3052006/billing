import type { Invoice } from '../types/billing'
import { accountingRepository, type LedgerLine, type LedgerTransaction } from './accountingRepository'
import { sqliteAvailable, sqlExecute, withSqliteTransaction } from '../persistence/sqliteHelpers'
import { roundMoney } from '../domain/calculations'
import { authService, requirePermission } from './authService'

export const accountingService = {
  listTransactions(): LedgerTransaction[] {
    return accountingRepository.listTransactions()
  },
  listAccounts() {
    return accountingRepository.accounts()
  },
  recordInvoice(invoice: Invoice) {
    accountingRepository.postInvoice(invoice)
  },
  recordInvoicePayment(invoiceId: string, date: string, amount: number, mode: string, paymentId?: string) {
    return accountingRepository.postPayment(invoiceId, date, amount, mode, paymentId)
  },
  recordPurchase(id: string, date: string, total: number, net: number, gst: number, supplier: string) {
    return accountingRepository.postPurchase(id, date, total, net, gst, supplier)
  },
  recordSupplierPayment(id: string, date: string, amount: number, mode: string, paymentId?: string) {
    return accountingRepository.postSupplierPayment(id, date, amount, mode, paymentId)
  },
  reverseDocument(id: string) {
    accountingRepository.reverseSource(id)
  },
  recordExpense(date: string, account: string, amount: number, mode: string, narration: string) {
    requirePermission('accounts.expense')
    const safeAmount = roundMoney(amount)
    if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
      throw new Error('Expense amount must be greater than zero.')
    }
    if (!account.trim() || !narration.trim()) {
      throw new Error('Account and narration are required.')
    }
    const expenseId = `EXP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
    const creditAccount = String(mode || '').trim().toLowerCase() === 'cash' ? 'Cash in Hand' : 'HDFC Bank - Current A/c'
    return withSqliteTransaction(() => {
      const entry = accountingRepository.post({
        date,
        narration: narration.trim(),
        ref: expenseId,
        entries: [
          { account, debit: safeAmount, credit: 0 },
          { account: creditAccount, debit: 0, credit: safeAmount },
        ],
        createdBy: authService.getCurrentUser()?.displayName ?? 'User',
        source: 'expense',
        sourceId: expenseId,
        idempotencyKey: `expense:${expenseId}`,
      })
      if (sqliteAvailable()) {
        sqlExecute(
          'INSERT INTO expenses (id, account_name, amount, expense_date, payment_mode, narration, journal_entry_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [expenseId, account, safeAmount, date, mode, narration.trim(), entry.id]
        )
      }
      return entry
    })
  },
  postManualJournal(input: { date: string; narration: string; ref?: string; entries: LedgerLine[] }) {
    requirePermission('accounts.expense')
    const narration = input.narration.trim()
    if (!narration) throw new Error('Narration is required for a journal entry.')
    const journalKey = `manual:${crypto.randomUUID()}`
    return accountingRepository.post({
      date: input.date,
      narration,
      ref: input.ref?.trim() || `MAN-${Date.now()}`,
      entries: input.entries,
      createdBy: authService.getCurrentUser()?.displayName ?? 'User',
      source: 'journal',
      idempotencyKey: journalKey,
    })
  },
}
