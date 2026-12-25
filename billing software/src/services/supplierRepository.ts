import type { Supplier, SupplierTransaction } from '../types/suppliers'
import type { EntityId } from '../domain/types'
import { roundMoney } from '../domain/calculations'
import { escapeLike, sqliteAvailable, sqlExecute, sqlQuery } from '../persistence/sqliteHelpers'

const clone = <T,>(value: T): T =>
  typeof structuredClone === 'function' ? structuredClone(value) : (JSON.parse(JSON.stringify(value)) as T)

export interface SupplierRepository {
  list(): Supplier[]
  get(id: EntityId): Supplier | null
  search(query: string): Supplier[]
  create(supplier: Supplier): Supplier
  update(id: EntityId, changes: Partial<Supplier>): Supplier
}

export class InMemorySupplierRepository implements SupplierRepository {
  private suppliers: Supplier[]
  constructor(initial: Supplier[] = []) {
    this.suppliers = clone(initial)
  }
  list() {
    return clone(this.suppliers)
  }
  get(id: EntityId) {
    return clone(this.suppliers.find(s => s.id === id) ?? null)
  }
  search(query: string) {
    const q = query.trim().toLowerCase()
    return clone(
      !q
        ? this.suppliers
        : this.suppliers.filter(s => [s.id, s.name, s.contact, s.phone].some(v => v.toLowerCase().includes(q)))
    )
  }
  create(supplier: Supplier) {
    if (
      this.suppliers.some(
        s => s.name.trim().toLowerCase() === supplier.name.trim().toLowerCase() || s.phone === supplier.phone
      )
    ) {
      throw new Error('A supplier with this name or phone already exists.')
    }
    this.suppliers = [clone(supplier), ...this.suppliers]
    return clone(supplier)
  }
  update(id: EntityId, changes: Partial<Supplier>) {
    const i = this.suppliers.findIndex(s => s.id === id)
    if (i < 0) throw new Error('Supplier was not found.')
    const next: Supplier = { ...this.suppliers[i], ...changes, id }
    if (
      this.suppliers.some(
        (s, idx) => idx !== i && (s.name.toLowerCase() === next.name.toLowerCase() || s.phone === next.phone)
      )
    ) {
      throw new Error('Another supplier already uses this name or phone.')
    }
    this.suppliers[i] = next
    return clone(next)
  }
}

interface SupplierLedgerSummary {
  totalPurchases: number
  outstanding: number
  lastTransaction: string
  transactions: SupplierTransaction[]
}

const EMPTY_SUPPLIER_LEDGER: SupplierLedgerSummary = {
  totalPurchases: 0,
  outstanding: 0,
  lastTransaction: '—',
  transactions: [],
}

function loadBulkSupplierLedgers(rows: Record<string, unknown>[]): Map<string, SupplierLedgerSummary> {
  const result = new Map<string, SupplierLedgerSummary>()
  if (rows.length === 0) return result

  const idByLowerName = new Map<string, string>()
  const knownIds = new Set<string>()
  for (const r of rows) {
    const id = String(r.id)
    knownIds.add(id)
    idByLowerName.set(String(r.name).toLowerCase(), id)
  }

  // 2 bulk SQL queries total instead of N + N*M queries per supplier
  const purchases = sqlQuery<Record<string, unknown>>(
    "SELECT id, supplier_id, supplier_name, purchase_date, total, balance FROM purchases WHERE lifecycle = 'CONFIRMED' ORDER BY purchase_date ASC, rowid ASC"
  )
  const payments = purchases.length
    ? sqlQuery<Record<string, unknown>>(
        'SELECT id, purchase_id, payment_date, amount FROM supplier_payments ORDER BY payment_date ASC, rowid ASC'
      )
    : []

  const paymentsByPurchase = new Map<string, Record<string, unknown>[]>()
  for (const pay of payments) {
    const poId = String(pay.purchase_id)
    let list = paymentsByPurchase.get(poId)
    if (!list) {
      list = []
      paymentsByPurchase.set(poId, list)
    }
    list.push(pay)
  }

  const runningBySupplier = new Map<string, number>()
  for (const po of purchases) {
    const rawSupId = po.supplier_id ? String(po.supplier_id) : ''
    const supId =
      rawSupId && knownIds.has(rawSupId)
        ? rawSupId
        : idByLowerName.get(String(po.supplier_name || '').toLowerCase())
    if (!supId) continue

    let summary = result.get(supId)
    if (!summary) {
      summary = { totalPurchases: 0, outstanding: 0, lastTransaction: '—', transactions: [] }
      result.set(supId, summary)
    }

    const total = roundMoney(Number(po.total) || 0)
    const balance = roundMoney(Number(po.balance) || 0)
    const date = String(po.purchase_date)
    const poId = String(po.id)
    let running = roundMoney((runningBySupplier.get(supId) ?? 0) + total)

    summary.totalPurchases = roundMoney(summary.totalPurchases + total)
    summary.outstanding = roundMoney(summary.outstanding + balance)
    summary.lastTransaction = date
    summary.transactions.push({
      id: `TXN-${poId}`,
      date,
      type: 'purchase',
      ref: poId,
      amount: total,
      balance: running,
    })

    const poPays = paymentsByPurchase.get(poId)
    if (poPays) {
      for (const pay of poPays) {
        const amount = roundMoney(Number(pay.amount) || 0)
        running = roundMoney(Math.max(0, running - amount))
        summary.lastTransaction = String(pay.payment_date)
        summary.transactions.push({
          id: String(pay.id),
          date: String(pay.payment_date),
          type: 'payment',
          ref: poId,
          amount,
          balance: running,
        })
      }
    }
    runningBySupplier.set(supId, running)
  }

  for (const summary of result.values()) {
    summary.transactions.reverse()
  }
  return result
}

function mapSupplierRow(r: Record<string, unknown>, ledger: SupplierLedgerSummary): Supplier {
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
    category: r.category as Supplier['category'],
    status: r.status as Supplier['status'],
    creditLimit: Number(r.credit_limit),
    outstanding: ledger.outstanding,
    totalPurchases: ledger.totalPurchases,
    since: String(r.since),
    lastTransaction: ledger.lastTransaction !== '—' ? ledger.lastTransaction : String(r.last_transaction ?? '—'),
    paymentTerms: r.payment_terms ? String(r.payment_terms) : 'Immediate',
    transactions: ledger.transactions,
    notes: r.notes ? String(r.notes) : undefined,
    bankName: r.bank_name ? String(r.bank_name) : undefined,
    accountNumber: r.account_number ? String(r.account_number) : undefined,
    ifsc: r.ifsc ? String(r.ifsc) : undefined,
    upiId: r.upi_id ? String(r.upi_id) : undefined,
  }
}

class SQLiteSupplierRepository extends InMemorySupplierRepository {
  constructor() {
    super([])
  }

  private write(s: Supplier) {
    const nowIso = new Date().toISOString()
    sqlExecute(
      'INSERT INTO suppliers (id, name, contact, phone, alt_phone, email, address, city, state, pincode, gstin, pan, category, status, credit_limit, since, last_transaction, payment_terms, notes, bank_name, account_number, ifsc, upi_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        s.id,
        s.name,
        s.contact,
        s.phone,
        s.altPhone ?? null,
        s.email ?? null,
        s.address,
        s.city,
        s.state,
        s.pincode,
        s.gstin ?? null,
        s.pan ?? null,
        s.category,
        s.status,
        s.creditLimit,
        s.since,
        s.lastTransaction,
        s.paymentTerms ?? null,
        s.notes ?? null,
        s.bankName ?? null,
        s.accountNumber ?? null,
        s.ifsc ?? null,
        s.upiId ?? null,
        nowIso,
        nowIso,
      ]
    )
  }

  private mapMany(rows: Record<string, unknown>[]): Supplier[] {
    if (rows.length === 0) return []
    const ledgers = loadBulkSupplierLedgers(rows)
    return rows.map(r => mapSupplierRow(r, ledgers.get(String(r.id)) ?? EMPTY_SUPPLIER_LEDGER))
  }

  list() {
    return this.mapMany(sqlQuery<Record<string, unknown>>('SELECT * FROM suppliers ORDER BY rowid DESC'))
  }

  get(id: EntityId) {
    const rows = sqlQuery<Record<string, unknown>>('SELECT * FROM suppliers WHERE id = ?', [id])
    return rows.length ? this.mapMany(rows)[0] : null
  }

  search(q: string) {
    const trimmed = q.trim()
    if (!trimmed) return this.list()
    const l = `%${escapeLike(trimmed)}%`
    return this.mapMany(
      sqlQuery<Record<string, unknown>>(
        "SELECT * FROM suppliers WHERE id LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\' OR contact LIKE ? ESCAPE '\\' OR phone LIKE ? ESCAPE '\\' ORDER BY rowid DESC",
        [l, l, l, l]
      )
    )
  }

  create(s: Supplier) {
    if (sqlQuery('SELECT id FROM suppliers WHERE name COLLATE NOCASE = ? OR phone = ?', [s.name, s.phone]).length) {
      throw new Error('A supplier with this name or phone already exists.')
    }
    this.write(s)
    return this.get(s.id) ?? s
  }

  update(id: EntityId, changes: Partial<Supplier>) {
    const c = this.get(id)
    if (!c) throw new Error('Supplier was not found.')
    const n: Supplier = { ...c, ...changes, id }
    if (
      sqlQuery('SELECT id FROM suppliers WHERE (name COLLATE NOCASE = ? OR phone = ?) AND id != ?', [
        n.name,
        n.phone,
        id,
      ]).length
    ) {
      throw new Error('Another supplier already uses this name or phone.')
    }
    sqlExecute(
      'UPDATE suppliers SET name=?, contact=?, phone=?, alt_phone=?, email=?, address=?, city=?, state=?, pincode=?, gstin=?, pan=?, category=?, status=?, credit_limit=?, since=?, last_transaction=?, payment_terms=?, notes=?, bank_name=?, account_number=?, ifsc=?, upi_id=?, updated_at=? WHERE id=?',
      [
        n.name,
        n.contact,
        n.phone,
        n.altPhone ?? null,
        n.email ?? null,
        n.address,
        n.city,
        n.state,
        n.pincode,
        n.gstin ?? null,
        n.pan ?? null,
        n.category,
        n.status,
        n.creditLimit,
        n.since,
        n.lastTransaction,
        n.paymentTerms ?? null,
        n.notes ?? null,
        n.bankName ?? null,
        n.accountNumber ?? null,
        n.ifsc ?? null,
        n.upiId ?? null,
        new Date().toISOString(),
        id,
      ]
    )
    return this.get(id) ?? n
  }
}

export const supplierRepository: SupplierRepository = sqliteAvailable()
  ? new SQLiteSupplierRepository()
  : new InMemorySupplierRepository()
