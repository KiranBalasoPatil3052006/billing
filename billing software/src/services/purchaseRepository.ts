import type { PurchaseOrder } from '../types/purchases'
import type { EntityId } from '../domain/types'
import { sqliteAvailable, sqlExecute, sqlQuery, parseJson, json, withSqliteTransaction } from '../persistence/sqliteHelpers'

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T

export interface PurchaseRepository {
  list(): PurchaseOrder[]
  get(id: EntityId): PurchaseOrder | null
  create(order: PurchaseOrder, supplierId?: string | null): PurchaseOrder
  update(id: EntityId, changes: Partial<PurchaseOrder>, supplierId?: string | null): PurchaseOrder
}

export class InMemoryPurchaseRepository implements PurchaseRepository {
  private purchases: PurchaseOrder[]

  constructor(initialPurchases: PurchaseOrder[] = []) {
    this.purchases = clone(initialPurchases).map(purchase => ({
      ...purchase,
      lifecycle:
        purchase.lifecycle ??
        (purchase.status === 'cancelled' ? 'CANCELLED' : purchase.status === 'received' ? 'CONFIRMED' : 'DRAFT'),
    }))
  }

  list() {
    return clone(this.purchases)
  }

  get(id: EntityId) {
    return clone(this.purchases.find(purchase => purchase.id === id) ?? null)
  }

  create(order: PurchaseOrder, _supplierId?: string | null) {
    this.purchases = [clone(order), ...this.purchases]
    return clone(order)
  }

  update(id: EntityId, changes: Partial<PurchaseOrder>, _supplierId?: string | null) {
    const index = this.purchases.findIndex(purchase => purchase.id === id)
    if (index < 0) throw new Error('Purchase was not found.')
    this.purchases[index] = { ...this.purchases[index], ...changes, id }
    return clone(this.purchases[index])
  }
}

function persistPurchase(order: PurchaseOrder, supplierId?: string | null) {
  const existingSupplierId =
    supplierId !== undefined
      ? supplierId
      : (sqlQuery<{ supplier_id: string | null }>('SELECT supplier_id FROM purchases WHERE id = ?', [order.id])[0]
          ?.supplier_id ??
        sqlQuery<{ id: string }>('SELECT id FROM suppliers WHERE name COLLATE NOCASE = ? LIMIT 1', [order.supplier])[0]
          ?.id ??
        null)

  // Use INSERT ... ON CONFLICT DO UPDATE (never INSERT OR REPLACE!) so FK children
  // in supplier_payments are never deleted or blocked by FK constraints.
  sqlExecute(
    `INSERT INTO purchases (
      id, supplier_id, supplier_name, status, lifecycle, purchase_date,
      subtotal, gst_amount, discount, total, paid, balance, payment_mode, notes, metadata_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      supplier_id = excluded.supplier_id,
      supplier_name = excluded.supplier_name,
      status = excluded.status,
      lifecycle = excluded.lifecycle,
      purchase_date = excluded.purchase_date,
      subtotal = excluded.subtotal,
      gst_amount = excluded.gst_amount,
      discount = excluded.discount,
      total = excluded.total,
      paid = excluded.paid,
      balance = excluded.balance,
      payment_mode = excluded.payment_mode,
      notes = excluded.notes,
      metadata_json = excluded.metadata_json`,
    [
      order.id,
      existingSupplierId,
      order.supplier,
      order.status,
      order.lifecycle ?? 'DRAFT',
      order.date,
      order.subtotal,
      order.gstAmount,
      order.discount,
      order.total,
      order.paid,
      order.balance,
      order.paymentMode,
      order.notes,
      json(order),
    ]
  )

  sqlExecute('DELETE FROM purchase_items WHERE purchase_id = ?', [order.id])
  for (const item of order.items) {
    sqlExecute(
      'INSERT INTO purchase_items (purchase_id, product_id, description, qty, rate, gst_pct) VALUES (?, ?, ?, ?, ?, ?)',
      [order.id, item.productId ?? null, item.name, item.qty, item.rate, item.gstPct]
    )
  }
}

class SQLitePurchaseRepository extends InMemoryPurchaseRepository {
  constructor() {
    super([])
  }

  list() {
    return sqlQuery<Record<string, unknown>>('SELECT metadata_json FROM purchases ORDER BY rowid DESC')
      .map(r => parseJson<PurchaseOrder>(r.metadata_json, null as unknown as PurchaseOrder))
      .filter(Boolean)
  }

  get(id: EntityId) {
    const r = sqlQuery<Record<string, unknown>>('SELECT metadata_json FROM purchases WHERE id = ?', [id])[0]
    return r ? parseJson<PurchaseOrder>(r.metadata_json, null as unknown as PurchaseOrder) : null
  }

  create(order: PurchaseOrder, supplierId?: string | null) {
    return withSqliteTransaction(() => {
      persistPurchase(order, supplierId)
      return clone(order)
    })
  }

  update(id: EntityId, changes: Partial<PurchaseOrder>, supplierId?: string | null) {
    return withSqliteTransaction(() => {
      const current = this.get(id)
      if (!current) throw new Error('Purchase was not found.')
      const next: PurchaseOrder = { ...current, ...changes, id }
      persistPurchase(next, supplierId)
      return clone(next)
    })
  }
}

export const purchaseRepository: PurchaseRepository = sqliteAvailable()
  ? new SQLitePurchaseRepository()
  : new InMemoryPurchaseRepository()
