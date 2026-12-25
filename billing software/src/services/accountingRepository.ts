import { ACCOUNTS } from '../constants/accounts'
import type { Account, JournalEntry } from '../types/accounts'
import type { Invoice } from '../types/billing'
import { roundMoney } from '../domain/calculations'
import { sqliteAvailable, sqlExecute, sqlQuery, withSqliteTransaction } from '../persistence/sqliteHelpers'

export type AccountingSource = 'invoice' | 'invoice_payment' | 'purchase' | 'supplier_payment' | 'expense' | 'journal'
export interface LedgerLine {
  account: string
  debit: number
  credit: number
}
export interface LedgerTransaction extends JournalEntry {
  source: AccountingSource
  sourceId?: string
  idempotencyKey: string
  reversed?: boolean
}

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T
const cashAccount = (mode?: string) => (String(mode || '').trim().toLowerCase() === 'cash' ? 'Cash in Hand' : 'HDFC Bank - Current A/c')

function nextJournalId(ids: string[]): string {
  let max = 0
  for (const id of ids) {
    const match = id.match(/^JE-(\d+)$/i)
    if (match) {
      const n = Number(match[1])
      if (Number.isFinite(n) && n > max) max = n
    }
  }
  return `JE-${String(max + 1).padStart(4, '0')}`
}

export class InMemoryAccountingRepository {
  private transactions: LedgerTransaction[] = []
  private accountsSeeded = false

  private ensureAccountsSeeded() {
    if (!sqliteAvailable() || this.accountsSeeded) return
    for (const account of ACCOUNTS) {
      sqlExecute('INSERT OR IGNORE INTO accounts (name, account_type) VALUES (?, ?)', [account.name, account.type])
    }
    this.accountsSeeded = true
  }

  private refreshFromDb() {
    if (!sqliteAvailable()) return
    this.ensureAccountsSeeded()
    // Bulk-load entries and lines in 2 queries (eliminates 1+N sync IPC calls)
    const stored = sqlQuery<Record<string, unknown>>('SELECT * FROM journal_entries ORDER BY rowid DESC')
    if (stored.length === 0) {
      this.transactions = []
      return
    }
    const allLines = sqlQuery<Record<string, unknown>>(
      'SELECT journal_entry_id, account_name, debit, credit FROM journal_entry_lines ORDER BY rowid ASC'
    )
    const linesByEntry = new Map<string, LedgerLine[]>()
    for (const line of allLines) {
      const jeId = String(line.journal_entry_id)
      let bucket = linesByEntry.get(jeId)
      if (!bucket) {
        bucket = []
        linesByEntry.set(jeId, bucket)
      }
      bucket.push({
        account: String(line.account_name),
        debit: Number(line.debit),
        credit: Number(line.credit),
      })
    }
    this.transactions = stored.map(row => {
      const id = String(row.id)
      const entries = linesByEntry.get(id) ?? []
      return {
        id,
        date: String(row.entry_date),
        narration: String(row.narration),
        ref: String(row.reference ?? ''),
        entries,
        totalAmount: roundMoney(entries.reduce((sum, line) => sum + line.debit, 0)),
        createdBy: String(row.created_by),
        source: row.source as AccountingSource,
        sourceId: row.source_id ? String(row.source_id) : undefined,
        idempotencyKey: String(row.idempotency_key),
        reversed: Boolean(row.reversed_at),
      }
    })
  }

  listTransactions() {
    this.refreshFromDb()
    return clone(this.transactions.filter(t => !t.reversed))
  }

  post(input: Omit<LedgerTransaction, 'id' | 'totalAmount'>) {
    if (!input.entries.length) {
      throw new Error('Journal entry must include at least two lines.')
    }
    for (const line of input.entries) {
      if (!line.account || !line.account.trim()) throw new Error('Account name is required on every journal line.')
      if (!Number.isFinite(line.debit) || !Number.isFinite(line.credit) || line.debit < 0 || line.credit < 0) {
        throw new Error('Journal entry amounts must be valid non-negative numbers.')
      }
      if (line.debit > 0 && line.credit > 0) {
        throw new Error('A journal line cannot contain both debit and credit values.')
      }
    }

    const sanitizedEntries = input.entries
      .filter(line => line.debit > 0 || line.credit > 0)
      .map(line => ({
        account: line.account,
        debit: roundMoney(line.debit),
        credit: roundMoney(line.credit),
      }))

    const debit = roundMoney(sanitizedEntries.reduce((sum, line) => sum + line.debit, 0))
    const credit = roundMoney(sanitizedEntries.reduce((sum, line) => sum + line.credit, 0))
    if (debit <= 0 || Math.abs(debit - credit) > 0.01) {
      throw new Error('Accounting transaction must have equal, positive debits and credits.')
    }

    const persist = () => {
      this.refreshFromDb()
      const existingActive = this.transactions.find(t => !t.reversed && t.idempotencyKey === input.idempotencyKey)
      if (existingActive) return clone(existingActive)

      const id = nextJournalId(this.transactions.map(t => t.id))
      const effectiveKey = this.transactions.some(t => t.idempotencyKey === input.idempotencyKey)
        ? `${input.idempotencyKey}:${crypto.randomUUID().slice(0, 8)}`
        : input.idempotencyKey

      const entry: LedgerTransaction = {
        ...input,
        id,
        idempotencyKey: effectiveKey,
        entries: sanitizedEntries,
        totalAmount: debit,
      }

      if (sqliteAvailable()) {
        this.ensureAccountsSeeded()
        sqlExecute(
          'INSERT INTO journal_entries (id, entry_date, narration, reference, created_by, source, source_id, idempotency_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [
            entry.id,
            entry.date,
            entry.narration,
            entry.ref,
            entry.createdBy,
            entry.source,
            entry.sourceId ?? null,
            entry.idempotencyKey,
          ]
        )
        for (const line of entry.entries) {
          sqlExecute(
            'INSERT INTO journal_entry_lines (journal_entry_id, account_name, debit, credit) VALUES (?, ?, ?, ?)',
            [entry.id, line.account, line.debit, line.credit]
          )
        }
      }

      // Mutate in-memory state only AFTER SQLite writes succeed
      this.transactions = [entry, ...this.transactions]
      return clone(entry)
    }

    return sqliteAvailable() ? withSqliteTransaction(persist) : persist()
  }

  reverseSource(sourceId: string) {
    if (sqliteAvailable()) {
      withSqliteTransaction(() => {
        sqlExecute('UPDATE journal_entries SET reversed_at = ? WHERE source_id = ? AND reversed_at IS NULL', [
          new Date().toISOString(),
          sourceId,
        ])
      })
    }
    this.transactions = this.transactions.map(t => (t.sourceId === sourceId ? { ...t, reversed: true } : t))
  }

  accounts(): Account[] {
    const totals = new Map<string, { debit: number; credit: number }>()
    if (sqliteAvailable()) {
      this.ensureAccountsSeeded()
      // Single aggregated SQL query instead of loading every journal entry + line over IPC
      const rows = sqlQuery<{ account_name: string; debit: number; credit: number }>(
        'SELECT l.account_name AS account_name, COALESCE(SUM(l.debit), 0) AS debit, COALESCE(SUM(l.credit), 0) AS credit FROM journal_entry_lines l INNER JOIN journal_entries j ON j.id = l.journal_entry_id WHERE j.reversed_at IS NULL GROUP BY l.account_name'
      )
      for (const row of rows) {
        totals.set(String(row.account_name), {
          debit: Number(row.debit) || 0,
          credit: Number(row.credit) || 0,
        })
      }
    } else {
      for (const tx of this.listTransactions()) {
        for (const line of tx.entries) {
          const current = totals.get(line.account) ?? { debit: 0, credit: 0 }
          current.debit += line.debit
          current.credit += line.credit
          totals.set(line.account, current)
        }
      }
    }
    return ACCOUNTS.map(account => {
      const total = totals.get(account.name) ?? { debit: 0, credit: 0 }
      const debitNormal = account.type === 'asset' || account.type === 'expense'
      return {
        ...account,
        debit: roundMoney(total.debit),
        credit: roundMoney(total.credit),
        balance: roundMoney(debitNormal ? total.debit - total.credit : total.credit - total.debit),
      }
    })
  }

  postInvoice(invoice: Invoice) {
    if (invoice.status === 'draft' || invoice.status === 'cancelled') return
    const total = roundMoney(invoice.total)
    if (total <= 0) return
    const gst = roundMoney(invoice.gstAmount)
    const cgst = roundMoney(gst / 2)
    const sgst = roundMoney(gst - cgst)
    const netSales = roundMoney(Math.max(0, total - gst))

    const entries: LedgerLine[] = [{ account: 'Sundry Debtors', debit: total, credit: 0 }]
    if (netSales > 0) entries.push({ account: 'Sales Revenue', debit: 0, credit: netSales })
    if (cgst > 0) entries.push({ account: 'GST Payable (CGST)', debit: 0, credit: cgst })
    if (sgst > 0) entries.push({ account: 'GST Payable (SGST)', debit: 0, credit: sgst })

    this.post({
      date: invoice.date,
      narration: `Sales invoice to ${invoice.customer}`,
      ref: invoice.id,
      entries,
      createdBy: 'System',
      source: 'invoice',
      sourceId: invoice.id,
      idempotencyKey: `invoice:${invoice.id}`,
    })
    if (invoice.paid > 0) {
      const initialPayment = invoice.payments?.[0]
      this.postPayment(invoice.id, initialPayment?.date ?? invoice.date, invoice.paid, invoice.paymentMode, initialPayment?.id)
    }
  }

  postPayment(invoiceId: string, date: string, amount: number, mode: string, paymentId?: string) {
    const safeAmount = roundMoney(amount)
    if (safeAmount <= 0) throw new Error('Payment amount must be greater than zero.')
    const idempotencyKey = paymentId
      ? `invoice-payment:${paymentId}`
      : `invoice-payment:${invoiceId}:${safeAmount}:${date}`
    return this.post({
      date,
      narration: `Payment received for ${invoiceId}`,
      ref: paymentId || `PAY-${invoiceId}`,
      entries: [
        { account: cashAccount(mode), debit: safeAmount, credit: 0 },
        { account: 'Sundry Debtors', debit: 0, credit: safeAmount },
      ],
      createdBy: 'System',
      source: 'invoice_payment',
      sourceId: invoiceId,
      idempotencyKey,
    })
  }

  postPurchase(id: string, date: string, total: number, _net: number, gst: number, supplier: string) {
    const safeTotal = roundMoney(total)
    if (safeTotal <= 0) return
    const safeGst = roundMoney(Math.max(0, Math.min(gst, safeTotal)))
    const safeNet = roundMoney(Math.max(0, safeTotal - safeGst))

    const entries: LedgerLine[] = []
    if (safeNet > 0) entries.push({ account: 'Stock / Inventory', debit: safeNet, credit: 0 })
    if (safeGst > 0) entries.push({ account: 'GST Input Credit', debit: safeGst, credit: 0 })
    entries.push({ account: 'Sundry Creditors', debit: 0, credit: safeTotal })

    return this.post({
      date,
      narration: `Purchase from ${supplier}`,
      ref: id,
      entries,
      createdBy: 'System',
      source: 'purchase',
      sourceId: id,
      idempotencyKey: `purchase:${id}`,
    })
  }

  postSupplierPayment(id: string, date: string, amount: number, mode: string, paymentId?: string) {
    const safeAmount = roundMoney(amount)
    if (safeAmount <= 0) throw new Error('Payment amount must be greater than zero.')
    const idempotencyKey = paymentId
      ? `supplier-payment:${paymentId}`
      : `supplier-payment:${id}:${safeAmount}:${date}`
    return this.post({
      date,
      narration: `Payment made for ${id}`,
      ref: paymentId || `PAY-${id}`,
      entries: [
        { account: 'Sundry Creditors', debit: safeAmount, credit: 0 },
        { account: cashAccount(mode), debit: 0, credit: safeAmount },
      ],
      createdBy: 'System',
      source: 'supplier_payment',
      sourceId: id,
      idempotencyKey,
    })
  }
}

export const accountingRepository = new InMemoryAccountingRepository()
