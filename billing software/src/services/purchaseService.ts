import { calculateInvoiceTotals, roundMoney } from '../domain/calculations'
import type { EntityId, PurchaseLifecycle } from '../domain/types'
import { supplierRepository, type SupplierRepository } from './supplierRepository'
import type { PurchaseItem, PurchaseOrder } from '../types/purchases'
import { inventoryRepository, type InventoryRepository } from './inventoryRepository'
import { purchaseRepository, type PurchaseRepository } from './purchaseRepository'
import type { CreatePurchaseInput } from './contracts'
import { accountingService } from './accountingService'
import { authService, requirePermission } from './authService'
import { sqliteAvailable, sqlExecute, sqlQuery, withSqliteTransaction } from '../persistence/sqliteHelpers'
import { auditService } from './auditService'
import { localDateISO } from '../shared/validation'

function nextId(orders: PurchaseOrder[]) {
  let highest = 1041
  for (const order of orders) {
    const match = order.id.match(/(\d+)$/)
    if (match) {
      const n = Number(match[1])
      if (Number.isFinite(n) && n > highest) highest = n
    }
  }
  return `PO-${highest + 1}`
}

function statusFor(lifecycle: PurchaseLifecycle): PurchaseOrder['status'] {
  return lifecycle === 'CONFIRMED' ? 'received' : lifecycle === 'CANCELLED' ? 'cancelled' : 'pending'
}

export class PurchaseService {
  constructor(
    private readonly repository: PurchaseRepository = purchaseRepository,
    private readonly inventory: InventoryRepository = inventoryRepository,
    private readonly suppliers: SupplierRepository = supplierRepository
  ) {}

  async listPurchases() {
    return this.repository.list()
  }

  async getPurchase(id: EntityId) {
    return this.repository.get(id)
  }

  async createPurchase(input: CreatePurchaseInput) {
    requirePermission('purchases.create')
    const supplier = input.supplierId
      ? this.suppliers.get(input.supplierId)
      : this.suppliers.list().find(entry => entry.name.toLowerCase() === input.supplierName.trim().toLowerCase())
    if (!supplier || supplier.status !== 'active') {
      throw new Error('Select an active supplier from the supplier list.')
    }
    if (!input.items.length) throw new Error('Add at least one purchase item.')

    const allProducts = this.inventory.listProducts()
    const items: PurchaseItem[] = input.items.map((item, index) => {
      // Exact product match by productId / id / exact case-insensitive name (never fuzzy [0]!)
      const product =
        (item.productId ? allProducts.find(p => p.id === item.productId) : undefined) ??
        allProducts.find(p => p.id === item.id) ??
        allProducts.find(p => p.name.toLowerCase() === item.name.trim().toLowerCase())
      if (!product) {
        throw new Error(`Product "${item.name || index + 1}" was not found in Inventory.`)
      }
      if (!Number.isFinite(item.qty) || item.qty <= 0) {
        throw new Error(`Quantity for ${product.name} must be greater than zero.`)
      }
      if (!Number.isFinite(item.rate) || item.rate <= 0) {
        throw new Error(`Purchase rate for ${product.name} must be greater than zero.`)
      }
      if (!Number.isFinite(item.gstPct) || item.gstPct < 0 || item.gstPct > 100) {
        throw new Error(`GST for ${product.name} must be between 0 and 100%.`)
      }
      return {
        ...item,
        id: product.id,
        productId: product.id,
        name: product.name,
        unit: product.unit,
        amount: roundMoney(item.qty * item.rate),
      }
    })

    if (!Number.isFinite(input.discount) || input.discount < 0) {
      throw new Error('Discount cannot be negative.')
    }
    const rawTotals = calculateInvoiceTotals(
      items.map(item => ({ quantity: item.qty, rate: item.rate, taxRate: item.gstPct })),
      0
    )
    if (input.discount > rawTotals.subtotal + rawTotals.taxTotal) {
      throw new Error('Discount cannot exceed the purchase amount.')
    }
    const totals = calculateInvoiceTotals(
      items.map(item => ({ quantity: item.qty, rate: item.rate, taxRate: item.gstPct })),
      input.discount
    )

    // Draft purchases stay unpaid until confirmed (intended payment mode is retained)
    const order: PurchaseOrder = {
      id: nextId(this.repository.list()),
      supplier: supplier.name,
      supplierGstin: supplier.gstin ?? '',
      phone: supplier.phone,
      date: input.date,
      expectedDate: input.expectedDate ?? '',
      status: 'pending',
      lifecycle: 'DRAFT',
      items,
      subtotal: totals.subtotal,
      gstAmount: totals.taxTotal,
      discount: totals.discount,
      total: totals.total,
      paid: 0,
      balance: totals.total,
      paymentMode: input.paymentMode,
      notes: input.notes ?? '',
      reference: input.reference,
    }
    return withSqliteTransaction(() => this.repository.create(order, supplier.id))
  }

  async confirmPurchase(id: EntityId) {
    requirePermission('purchases.edit')
    const purchase = this.repository.get(id)
    if (!purchase) throw new Error('Purchase was not found.')
    if (purchase.lifecycle === 'CONFIRMED') return purchase
    if (purchase.lifecycle === 'CANCELLED') throw new Error('A cancelled purchase cannot be confirmed.')

    const supplier = this.suppliers
      .list()
      .find(entry => entry.name.toLowerCase() === purchase.supplier.toLowerCase())

    return withSqliteTransaction(() => {
      for (const item of purchase.items) {
        if (!item.productId) {
          throw new Error(`Item "${item.name}" is not linked to an inventory product.`)
        }
        this.inventory.adjustStock(item.productId, {
          type: 'add',
          quantity: item.qty,
          reference: purchase.id,
          reason: 'Purchase confirmed',
        })
      }
      accountingService.recordPurchase(
        purchase.id,
        purchase.date,
        purchase.total,
        purchase.subtotal - purchase.discount,
        purchase.gstAmount,
        purchase.supplier
      )

      let paid = purchase.paid
      let balance = purchase.balance
      if (purchase.paymentMode && purchase.paymentMode !== 'Credit' && balance > 0) {
        const payAmount = roundMoney(balance)
        const paymentId = `PAY-${id}-INIT`
        const key = `supplier-payment:${paymentId}`
        const entry = accountingService.recordSupplierPayment(
          purchase.id,
          purchase.date,
          payAmount,
          purchase.paymentMode,
          paymentId
        )
        if (sqliteAvailable()) {
          const exists = sqlQuery('SELECT id FROM supplier_payments WHERE id = ?', [paymentId]).length > 0
          if (!exists) {
            sqlExecute(
              'INSERT INTO supplier_payments (id, supplier_id, purchase_id, amount, payment_date, payment_mode, journal_entry_id, idempotency_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
              [paymentId, supplier?.id ?? null, id, payAmount, purchase.date, purchase.paymentMode, entry.id, key]
            )
          }
        }
        paid = roundMoney(paid + payAmount)
        balance = 0
      }

      return this.repository.update(
        id,
        { lifecycle: 'CONFIRMED', status: statusFor('CONFIRMED'), paid, balance },
        supplier?.id ?? null
      )
    })
  }

  async cancelPurchase(id: EntityId) {
    requirePermission('purchases.cancel')
    const purchase = this.repository.get(id)
    if (!purchase) throw new Error('Purchase was not found.')
    if (purchase.lifecycle === 'CANCELLED') return purchase

    return withSqliteTransaction(() => {
      if (purchase.lifecycle === 'CONFIRMED') {
        for (const item of purchase.items) {
          if (item.productId) {
            this.inventory.adjustStock(item.productId, {
              type: 'remove',
              quantity: item.qty,
              reference: purchase.id,
              reason: 'Purchase cancelled',
            })
          }
        }
        accountingService.reverseDocument(purchase.id)
      }
      const cancelled = this.repository.update(id, {
        lifecycle: 'CANCELLED',
        status: statusFor('CANCELLED'),
        paid: 0,
        balance: 0,
      })
      auditService.record('purchase.cancel', {
        actorId: authService.getCurrentUser()?.id,
        entityId: purchase.id,
        metadata: { supplier: purchase.supplier, total: String(purchase.total) },
      })
      return cancelled
    })
  }

  async recordPayment(id: EntityId, amount: number, mode: string) {
    requirePermission('accounts.supplierPayment')
    const safeAmount = roundMoney(amount)
    const purchase = this.repository.get(id)
    if (!purchase) throw new Error('Purchase was not found.')
    if (purchase.lifecycle !== 'CONFIRMED') {
      throw new Error('Only a confirmed purchase can receive a payment.')
    }
    if (!Number.isFinite(safeAmount) || safeAmount <= 0 || safeAmount > purchase.balance + 0.009) {
      throw new Error('Payment must be greater than zero and no more than the balance payable.')
    }

    const effectiveAmount = Math.min(safeAmount, purchase.balance)
    const date = localDateISO()
    const paymentId = `PAY-${id}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
    const idempotencyKey = `supplier-payment:${paymentId}`
    const supplier = this.suppliers
      .list()
      .find(entry => entry.name.toLowerCase() === purchase.supplier.toLowerCase())

    return withSqliteTransaction(() => {
      const nextPaid = roundMoney(purchase.paid + effectiveAmount)
      const rawBalance = roundMoney(purchase.balance - effectiveAmount)
      const nextBalance = rawBalance <= 0.009 ? 0 : rawBalance
      const entry = accountingService.recordSupplierPayment(id, date, effectiveAmount, mode, paymentId)
      const updated = this.repository.update(
        id,
        {
          paid: nextPaid,
          balance: nextBalance,
          status: 'received',
          paymentMode: mode,
        },
        supplier?.id ?? null
      )
      if (sqliteAvailable()) {
        sqlExecute(
          'INSERT INTO supplier_payments (id, supplier_id, purchase_id, amount, payment_date, payment_mode, journal_entry_id, idempotency_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [paymentId, supplier?.id ?? null, id, effectiveAmount, date, mode, entry.id, idempotencyKey]
        )
      }
      auditService.record('payment', {
        actorId: authService.getCurrentUser()?.id,
        entityId: id,
        metadata: { type: 'purchase', amount: String(effectiveAmount), mode, paymentId },
      })
      return updated
    })
  }
}

export const purchaseService = new PurchaseService()
