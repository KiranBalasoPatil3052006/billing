import type { Customer, Transaction as CustomerTransaction } from '../types/customers'
import { roundMoney } from '../domain/calculations'
import { escapeLike, sqliteAvailable, sqlExecute, sqlQuery } from '../persistence/sqliteHelpers'

const clone = <T,>(value: T): T =>
  typeof structuredClone === 'function' ? structuredClone(value) : (JSON.parse(JSON.stringify(value)) as T)

export interface CustomerRepository {
  list(): Customer[]
  get(id: string): Customer | null
  search(query: string): Customer[]
  create(customer: Customer): Customer
  update(id: string, changes: Partial<Customer>): Customer
}

export class InMemoryCustomerRepository implements CustomerRepository {
  private customers: Customer[]
  constructor(initial: Customer[] = []) {
    this.customers = clone(initial)
  }
  list() {
    return clone(this.customers)
  }
  get(id: string) {
    return clone(this.customers.find(c => c.id === id) ?? null)
  }
  search(query: string) {
    const q = query.trim().toLowerCase()
    if (!q) return this.list()
    return clone(
      this.customers.filter(c => [c.id, c.name, c.contact, c.phone].some(v => v.toLowerCase().includes(q)))
    )
  }
  create(customer: Customer) {
    if (
      this.customers.some(
        c => c.name.trim().toLowerCase() === customer.name.trim().toLowerCase() || c.phone === customer.phone
      )
    ) {
      throw new Error('A customer with this name or phone already exists.')
    }
    this.customers = [clone(customer), ...this.customers]
    return clone(customer)
  }
  update(id: string, changes: Partial<Customer>) {
    const index = this.customers.findIndex(c => c.id === id)
    if (index < 0) throw new Error('Customer was not found.')
    const next: Customer = { ...this.customers[index], ...changes, id }
    if (
      this.customers.some(
        (c, i) => i !== index && (c.name.toLowerCase() === next.name.toLowerCase() || c.phone === next.phone)
      )
    ) {
      throw new Error('Another customer already uses this name or phone.')
    }
    this.customers[index] = next
    return clone(next)
  }
}

interface LedgerSummary {
  totalBusiness: number
  outstanding: number
  lastTransaction: string
  transactions: CustomerTransaction[]
}

const EMPTY_LEDGER: LedgerSummary = { totalBusiness: 0, outstanding: 0, lastTransaction: '—', transactions: [] }

function loadBulkCustomerLedgers(rows: Record<string, unknown>[]): Map<string, LedgerSummary> {
  const result = new Map<string, LedgerSummary>()
  if (rows.length === 0) return result

  const idByLowerName = new Map<string, string>()
  const knownIds = new Set<string>()
  for (const r of rows) {
    const id = String(r.id)
    knownIds.add(id)
    idByLowerName.set(String(r.name).toLowerCase(), id)
  }

  // 2 bulk SQL queries total instead of N + N*M queries per customer
  const invoices = sqlQuery<Record<string, unknown>>(
    "SELECT id, customer_id, customer_name, invoice_date, total, balance FROM invoices WHERE status NOT IN ('cancelled', 'draft') ORDER BY invoice_date ASC, rowid ASC"
  )
  const payments = invoices.length
    ? sqlQuery<Record<string, unknown>>(
        'SELECT id, invoice_id, payment_date, amount FROM invoice_payments ORDER BY payment_date ASC, rowid ASC'
      )
    : []

  const paymentsByInvoice = new Map<string, Record<string, unknown>[]>()
  for (const pay of payments) {
    const invId = String(pay.invoice_id)
    let list = paymentsByInvoice.get(invId)
    if (!list) {
      list = []
      paymentsByInvoice.set(invId, list)
    }
    list.push(pay)
  }

  const runningByCustomer = new Map<string, number>()
  for (const inv of invoices) {
    const rawCustId = inv.customer_id ? String(inv.customer_id) : ''
    const custId =
      rawCustId && knownIds.has(rawCustId)
        ? rawCustId
        : idByLowerName.get(String(inv.customer_name || '').toLowerCase())
    if (!custId) continue

    let summary = result.get(custId)
    if (!summary) {
      summary = { totalBusiness: 0, outstanding: 0, lastTransaction: '—', transactions: [] }
      result.set(custId, summary)
    }

    const total = roundMoney(Number(inv.total) || 0)
    const balance = roundMoney(Number(inv.balance) || 0)
    const date = String(inv.invoice_date)
    const invId = String(inv.id)
    let running = roundMoney((runningByCustomer.get(custId) ?? 0) + total)

    summary.totalBusiness = roundMoney(summary.totalBusiness + total)
    summary.outstanding = roundMoney(summary.outstanding + balance)
    summary.lastTransaction = date
    summary.transactions.push({
      id: `TXN-${invId}`,
      date,
      type: 'invoice',
      ref: invId,
      amount: total,
      balance: running,
    })

    const invPays = paymentsByInvoice.get(invId)
    if (invPays) {
      for (const pay of invPays) {
        const amount = roundMoney(Number(pay.amount) || 0)
        running = roundMoney(Math.max(0, running - amount))
        summary.lastTransaction = String(pay.payment_date)
        summary.transactions.push({
          id: String(pay.id),
          date: String(pay.payment_date),
          type: 'payment',
          ref: invId,
          amount,
          balance: running,
        })
      }
    }
    runningByCustomer.set(custId, running)
  }

  for (const summary of result.values()) {
    summary.transactions.reverse()
  }
  return result
}

function mapCustomerRow(r: Record<string, unknown>, ledger: LedgerSummary): Customer {
  const id = String(r.id)
  const name = String(r.name)
  return {
    id,
    name,
    contact: String(r.contact),
    phone: String(r.phone),
    altPhone: r.alt_phone ? String(r.alt_phone) : undefined,
    email: r.email ? String(r.email) : undefined,
    address: String(r.address),
    city: String(r.city),
    state: String(r.state),
    pincode: String(r.pincode),
    gstin: r.gstin ? String(r.gstin) : undefined,
    pan: r.pan ? String(r.pan) : undefined,
    group: r.category as Customer['group'],
    status: r.status as Customer['status'],
    creditLimit: Number(r.credit_limit),
    outstanding: ledger.outstanding,
    totalBusiness: ledger.totalBusiness,
    since: String(r.since),
    lastTransaction: ledger.lastTransaction !== '—' ? ledger.lastTransaction : String(r.last_transaction ?? '—'),
    transactions: ledger.transactions,
    notes: r.notes ? String(r.notes) : undefined,
  }
}

class SQLiteCustomerRepository extends InMemoryCustomerRepository {
  constructor() {
    super([])
  }

  private write(c: Customer) {
    const nowIso = new Date().toISOString()
    sqlExecute(
      'INSERT INTO customers (id, name, contact, phone, alt_phone, email, address, city, state, pincode, gstin, pan, category, status, credit_limit, since, last_transaction, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        c.id,
        c.name,
        c.contact,
        c.phone,
        c.altPhone ?? null,
        c.email ?? null,
        c.address,
        c.city,
        c.state,
        c.pincode,
        c.gstin ?? null,
        c.pan ?? null,
        c.group,
        c.status,
        c.creditLimit,
        c.since,
        c.lastTransaction,
        c.notes ?? null,
        nowIso,
        nowIso,
      ]
    )
  }

  private mapMany(rows: Record<string, unknown>[]): Customer[] {
    if (rows.length === 0) return []
    const ledgers = loadBulkCustomerLedgers(rows)
    return rows.map(r => mapCustomerRow(r, ledgers.get(String(r.id)) ?? EMPTY_LEDGER))
  }

  list() {
    return this.mapMany(sqlQuery<Record<string, unknown>>('SELECT * FROM customers ORDER BY rowid DESC'))
  }

  get(id: string) {
    const rows = sqlQuery<Record<string, unknown>>('SELECT * FROM customers WHERE id = ?', [id])
    return rows.length ? this.mapMany(rows)[0] : null
  }

  search(q: string) {
    const trimmed = q.trim()
    if (!trimmed) return this.list()
    const like = `%${escapeLike(trimmed)}%`
    return this.mapMany(
      sqlQuery<Record<string, unknown>>(
        "SELECT * FROM customers WHERE id LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\' OR contact LIKE ? ESCAPE '\\' OR phone LIKE ? ESCAPE '\\' ORDER BY rowid DESC",
        [like, like, like, like]
      )
    )
  }

  create(c: Customer) {
    if (sqlQuery('SELECT id FROM customers WHERE name COLLATE NOCASE = ? OR phone = ?', [c.name, c.phone]).length) {
      throw new Error('A customer with this name or phone already exists.')
    }
    this.write(c)
    return this.get(c.id) ?? c
  }

  update(id: string, changes: Partial<Customer>) {
    const current = this.get(id)
    if (!current) throw new Error('Customer was not found.')
    const next: Customer = { ...current, ...changes, id }
    if (
      sqlQuery('SELECT id FROM customers WHERE (name COLLATE NOCASE = ? OR phone = ?) AND id != ?', [
        next.name,
        next.phone,
        id,
      ]).length
    ) {
      throw new Error('Another customer already uses this name or phone.')
    }
    sqlExecute(
      'UPDATE customers SET name=?, contact=?, phone=?, alt_phone=?, email=?, address=?, city=?, state=?, pincode=?, gstin=?, pan=?, category=?, status=?, credit_limit=?, since=?, last_transaction=?, notes=?, updated_at=? WHERE id=?',
      [
        next.name,
        next.contact,
        next.phone,
        next.altPhone ?? null,
        next.email ?? null,
        next.address,
        next.city,
        next.state,
        next.pincode,
        next.gstin ?? null,
        next.pan ?? null,
        next.group,
        next.status,
        next.creditLimit,
        next.since,
        next.lastTransaction,
        next.notes ?? null,
        new Date().toISOString(),
        id,
      ]
    )
    return this.get(id) ?? next
  }
}

export const customerRepository: CustomerRepository = sqliteAvailable()
  ? new SQLiteCustomerRepository()
  : new InMemoryCustomerRepository()
