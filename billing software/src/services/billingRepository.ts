import type { Invoice, InvoiceItem } from '../types/billing'
import { customerRepository } from './customerRepository'
import { calculateInvoiceTotals, roundMoney } from '../domain/calculations'
import type { PaymentMode } from '../domain/types'
import { InMemoryInventoryRepository, inventoryRepository, type InventoryRepository } from './inventoryRepository'
import { accountingService } from './accountingService'
import { auditService } from './auditService'
import { authService } from './authService'
import { sqliteAvailable, sqlExecute, sqlQuery, parseJson, json, withSqliteTransaction } from '../persistence/sqliteHelpers'
import { localDateISO } from '../shared/validation'

export interface BillingInvoiceInput {
  customerId?: string
  customerName: string
  date: string
  dueDate?: string
  paymentMode: PaymentMode
  items: InvoiceItem[]
  discount: number
  notes?: string
  isDraft?: boolean
}

export interface BillingRepository {
  listInvoices(): Invoice[]
  getInvoice(id: string): Invoice | null
  createInvoice(input: BillingInvoiceInput): Invoice
  updateInvoice(id: string, changes: Partial<Invoice>): Invoice
  cancelInvoice(id: string): Invoice
  recordPayment(id: string, amount: number, mode: PaymentMode): Invoice
}

const clone = <T,>(value: T): T =>
  typeof structuredClone === 'function' ? structuredClone(value) : (JSON.parse(JSON.stringify(value)) as T)

function nextInvoiceId(invoices: Invoice[]) {
  let highest = 0
  for (const invoice of invoices) {
    const match = invoice.id.match(/(\d+)$/)
    if (match) {
      const n = Number(match[1])
      if (Number.isFinite(n) && n > highest) highest = n
    }
  }
  return `INV-${highest + 1}`
}

export class InMemoryBillingRepository implements BillingRepository {
  protected invoices: Invoice[] = []

  constructor(private inventory: InventoryRepository = new InMemoryInventoryRepository(), initial: Invoice[] = []) {
    this.invoices = clone(initial)
  }

  listInvoices() {
    return clone(this.invoices)
  }

  getInvoice(id: string) {
    return clone(this.invoices.find(invoice => invoice.id === id) ?? null)
  }

  createInvoice(input: BillingInvoiceInput) {
    const customerName = input.customerName.trim()
    if (!customerName) throw new Error('Customer name is required.')
    if (!input.items.length) throw new Error('Add at least one item to the invoice.')
    if (!Number.isFinite(input.discount) || input.discount < 0) {
      throw new Error('Discount must be a valid non-negative number.')
    }

    // Validate items and aggregate duplicate product quantities before stock check
    const requiredByProduct = new Map<string, { name: string; unit: string; stock: number; required: number }>()
    const normalizedItems: InvoiceItem[] = input.items.map(item => {
      if (!item.description.trim()) throw new Error('Every invoice line requires a description.')
      if (!Number.isFinite(item.qty) || item.qty <= 0) {
        throw new Error(`Quantity for ${item.description || 'an item'} must be greater than zero.`)
      }
      if (!Number.isFinite(item.rate) || item.rate < 0) {
        throw new Error(`Rate for ${item.description || 'an item'} is invalid.`)
      }
      if (!Number.isFinite(item.gstPct) || item.gstPct < 0 || item.gstPct > 100) {
        throw new Error(`GST % for ${item.description || 'an item'} must be between 0 and 100.`)
      }
      const product = this.findProduct(item)
      if (product && !input.isDraft) {
        const entry = requiredByProduct.get(product.id) ?? {
          name: product.name,
          unit: product.unit,
          stock: product.stock,
          required: 0,
        }
        entry.required += item.qty
        requiredByProduct.set(product.id, entry)
      }
      return {
        ...clone(item),
        productId: product?.id,
        amount: roundMoney(item.qty * item.rate),
      }
    })

    for (const check of requiredByProduct.values()) {
      if (check.stock < check.required) {
        throw new Error(
          `Insufficient stock for ${check.name}. Available: ${check.stock} ${check.unit}, required: ${check.required} ${check.unit}.`
        )
      }
    }

    const rawTotals = calculateInvoiceTotals(
      normalizedItems.map(item => ({ quantity: item.qty, rate: item.rate, taxRate: item.gstPct })),
      0
    )
    if (input.discount > rawTotals.subtotal + rawTotals.taxTotal) {
      throw new Error('Discount cannot exceed the invoice amount.')
    }
    const totals = calculateInvoiceTotals(
      normalizedItems.map(item => ({ quantity: item.qty, rate: item.rate, taxRate: item.gstPct })),
      input.discount
    )

    const id = nextInvoiceId(this.invoices)
    const resolvedCustomer = input.customerId
      ? customerRepository.get(input.customerId)
      : customerRepository.list().find(entry => entry.name.toLowerCase() === customerName.toLowerCase())
    if (input.customerId && !resolvedCustomer) throw new Error('The selected customer could not be found.')
    if (resolvedCustomer && resolvedCustomer.status !== 'active') {
      throw new Error('Inactive customers cannot be used for new invoices.')
    }

    const isDraft = Boolean(input.isDraft)
    const paid = isDraft || input.paymentMode === 'Credit' ? 0 : totals.total
    const balance = roundMoney(Math.max(0, totals.total - paid))
    const status: Invoice['status'] = isDraft
      ? 'draft'
      : balance <= 0.009
        ? 'paid'
        : input.paymentMode === 'Credit'
          ? 'pending'
          : 'partial'

    const invoice: Invoice = {
      id,
      customer: resolvedCustomer?.name ?? customerName,
      customerId: resolvedCustomer?.id,
      phone: resolvedCustomer?.phone ?? '',
      address: resolvedCustomer ? `${resolvedCustomer.address}, ${resolvedCustomer.city} - ${resolvedCustomer.pincode}` : '',
      gstin: resolvedCustomer?.gstin ?? '',
      date: input.date,
      dueDate: input.dueDate ?? input.date,
      status,
      items: normalizedItems,
      subtotal: totals.subtotal,
      gstAmount: totals.taxTotal,
      discount: totals.discount,
      total: totals.total,
      paid,
      balance: balance <= 0.009 ? 0 : balance,
      notes: input.notes ?? '',
      paymentMode: input.paymentMode,
      payments:
        paid > 0
          ? [{ id: `PAY-${id}-INIT`, invoiceId: id, amount: paid, mode: input.paymentMode, date: input.date }]
          : [],
    }

    if (invoice.status !== 'draft') {
      this.reduceStock(invoice)
      accountingService.recordInvoice(invoice)
    }
    this.invoices = [invoice, ...this.invoices]
    return clone(invoice)
  }

  updateInvoice(id: string, changes: Partial<Invoice>) {
    const index = this.invoices.findIndex(invoice => invoice.id === id)
    if (index < 0) throw new Error('Invoice was not found.')
    const current = this.invoices[index]
    if (current.status === 'cancelled') throw new Error('Cancelled invoices cannot be edited.')

    // Whitelist mutable fields so callers cannot corrupt id, total, paid, or balance
    const next: Invoice = {
      ...current,
      ...(changes.notes !== undefined ? { notes: changes.notes } : {}),
      ...(changes.dueDate !== undefined ? { dueDate: changes.dueDate } : {}),
      ...(changes.status !== undefined ? { status: changes.status } : {}),
      ...(changes.paymentMode !== undefined ? { paymentMode: changes.paymentMode } : {}),
      ...(changes.phone !== undefined ? { phone: changes.phone } : {}),
      ...(changes.address !== undefined ? { address: changes.address } : {}),
      ...(changes.gstin !== undefined ? { gstin: changes.gstin } : {}),
      ...(changes.payments !== undefined ? { payments: clone(changes.payments) } : {}),
      ...(changes.paid !== undefined ? { paid: roundMoney(changes.paid) } : {}),
      ...(changes.balance !== undefined ? { balance: roundMoney(Math.max(0, changes.balance)) } : {}),
    }
    this.invoices[index] = next
    return clone(next)
  }

  cancelInvoice(id: string) {
    const invoice = this.getInvoice(id)
    if (!invoice) throw new Error('Invoice was not found.')
    if (invoice.status === 'cancelled') return invoice
    if (invoice.status !== 'draft') {
      this.restoreStock(invoice)
      accountingService.reverseDocument(invoice.id)
    }
    this.invoices = this.invoices.map(entry =>
      entry.id === id ? { ...entry, status: 'cancelled', paid: 0, balance: 0 } : entry
    )
    auditService.record('invoice.cancel', {
      actorId: authService.getCurrentUser()?.id,
      entityId: invoice.id,
      metadata: { customer: invoice.customer, total: String(invoice.total) },
    })
    return clone(this.invoices.find(entry => entry.id === id) as Invoice)
  }

  recordPayment(id: string, amount: number, mode: PaymentMode) {
    const safeAmount = roundMoney(amount)
    if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
      throw new Error('Payment amount must be greater than zero.')
    }
    const invoice = this.getInvoice(id)
    if (!invoice) throw new Error('Invoice was not found.')
    if (invoice.status === 'cancelled') throw new Error('Cancelled invoices cannot receive payments.')
    if (invoice.status === 'draft') throw new Error('Draft invoices cannot receive payments.')
    if (safeAmount > invoice.balance + 0.009) {
      throw new Error('Payment cannot be greater than the balance due.')
    }

    const effectiveAmount = Math.min(safeAmount, invoice.balance)
    const date = localDateISO()
    const paymentId = `PAY-${id}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
    const paid = roundMoney(invoice.paid + effectiveAmount)
    const rawBalance = roundMoney(invoice.total - paid)
    const balance = rawBalance <= 0.009 ? 0 : rawBalance
    const status: Invoice['status'] = balance === 0 ? 'paid' : 'partial'

    accountingService.recordInvoicePayment(id, date, effectiveAmount, mode, paymentId)
    auditService.record('payment', {
      actorId: authService.getCurrentUser()?.id,
      entityId: id,
      metadata: { type: 'invoice', amount: String(effectiveAmount), mode, paymentId },
    })

    return this.updateInvoice(id, {
      paid,
      balance,
      status,
      paymentMode: mode,
      payments: [...(invoice.payments ?? []), { id: paymentId, invoiceId: id, amount: effectiveAmount, mode, date }],
    })
  }

  private reduceStock(invoice: Invoice) {
    for (const item of invoice.items) {
      const product = this.findProduct(item)
      if (product) {
        this.inventory.adjustStock(product.id, { type: 'remove', quantity: item.qty, reason: 'Sale', reference: invoice.id })
      }
    }
  }

  private restoreStock(invoice: Invoice) {
    for (const item of invoice.items) {
      const product = this.findProduct(item)
      if (product) {
        this.inventory.adjustStock(product.id, {
          type: 'add',
          quantity: item.qty,
          reason: 'Cancelled sale return',
          reference: invoice.id,
        })
      }
    }
  }

  private findProduct(item: InvoiceItem) {
    const products = this.inventory.listProducts()
    if (item.productId) {
      const byProductId = products.find(p => p.id === item.productId)
      if (byProductId) return byProductId
    }
    const byId = products.find(p => p.id === item.id)
    if (byId) return byId
    const byName = products.find(p => p.name.toLowerCase() === item.description.trim().toLowerCase())
    return byName ?? null
  }
}

class SQLiteBillingRepository extends InMemoryBillingRepository {
  constructor() {
    super(inventoryRepository, SQLiteBillingRepository.load())
  }

  private static load(): Invoice[] {
    const rows = sqlQuery<Record<string, unknown>>('SELECT id, metadata_json FROM invoices ORDER BY rowid DESC')
    if (rows.length) {
      return rows.map(r => parseJson<Invoice>(r.metadata_json, null as unknown as Invoice)).filter(Boolean)
    }
    return []
  }

  private static persist(invoice: Invoice) {
    const existing = sqlQuery<{ created_at: string }>('SELECT created_at FROM invoices WHERE id = ?', [invoice.id])[0]
    const createdAt = existing?.created_at || new Date().toISOString()

    // Use INSERT ... ON CONFLICT DO UPDATE (never INSERT OR REPLACE!) so FK children
    // in customer_payments / invoice_payments are not deleted or blocked by FK constraints.
    sqlExecute(
      `INSERT INTO invoices (
        id, customer_id, customer_name, phone, address, gstin, invoice_date, due_date, status,
        subtotal, gst_amount, discount, total, paid, balance, payment_mode, notes, created_at, metadata_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        customer_id = excluded.customer_id,
        customer_name = excluded.customer_name,
        phone = excluded.phone,
        address = excluded.address,
        gstin = excluded.gstin,
        invoice_date = excluded.invoice_date,
        due_date = excluded.due_date,
        status = excluded.status,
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
        invoice.id,
        invoice.customerId ?? null,
        invoice.customer,
        invoice.phone,
        invoice.address,
        invoice.gstin,
        invoice.date,
        invoice.dueDate,
        invoice.status,
        invoice.subtotal,
        invoice.gstAmount,
        invoice.discount,
        invoice.total,
        invoice.paid,
        invoice.balance,
        invoice.paymentMode,
        invoice.notes,
        createdAt,
        json(invoice),
      ]
    )

    sqlExecute('DELETE FROM invoice_items WHERE invoice_id = ?', [invoice.id])
    for (const item of invoice.items) {
      sqlExecute(
        'INSERT INTO invoice_items (invoice_id, product_id, description, qty, rate, gst_pct) VALUES (?, ?, ?, ?, ?, ?)',
        [invoice.id, item.productId ?? null, item.description, item.qty, item.rate, item.gstPct]
      )
    }

    for (const payment of invoice.payments ?? []) {
      const existsInInv = sqlQuery('SELECT id FROM invoice_payments WHERE id = ?', [payment.id]).length > 0
      if (!existsInInv) {
        sqlExecute(
          'INSERT INTO invoice_payments (id, invoice_id, amount, mode, payment_date) VALUES (?, ?, ?, ?, ?)',
          [payment.id, invoice.id, payment.amount, payment.mode, payment.date]
        )
      }
      const key = `invoice-payment:${payment.id}`
      const existsInCust = sqlQuery('SELECT id FROM customer_payments WHERE id = ?', [payment.id]).length > 0
      if (!existsInCust) {
        const entry = sqlQuery<{ id: string }>('SELECT id FROM journal_entries WHERE idempotency_key = ?', [key])[0]
        sqlExecute(
          'INSERT INTO customer_payments (id, customer_id, invoice_id, amount, payment_date, payment_mode, journal_entry_id, idempotency_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [payment.id, invoice.customerId ?? null, invoice.id, payment.amount, payment.date, payment.mode, entry?.id ?? null, key]
        )
      }
    }
  }

  private refresh() {
    this.invoices = SQLiteBillingRepository.load()
  }

  listInvoices() {
    this.refresh()
    return super.listInvoices()
  }

  getInvoice(id: string) {
    this.refresh()
    return super.getInvoice(id)
  }

  createInvoice(input: BillingInvoiceInput) {
    return withSqliteTransaction(() => {
      this.refresh()
      const invoice = super.createInvoice(input)
      SQLiteBillingRepository.persist(invoice)
      return invoice
    })
  }

  updateInvoice(id: string, changes: Partial<Invoice>) {
    return withSqliteTransaction(() => {
      this.refresh()
      const invoice = super.updateInvoice(id, changes)
      SQLiteBillingRepository.persist(invoice)
      return invoice
    })
  }

  cancelInvoice(id: string) {
    return withSqliteTransaction(() => {
      this.refresh()
      const invoice = super.cancelInvoice(id)
      SQLiteBillingRepository.persist(invoice)
      return invoice
    })
  }

  recordPayment(id: string, amount: number, mode: PaymentMode) {
    return withSqliteTransaction(() => {
      this.refresh()
      const invoice = super.recordPayment(id, amount, mode)
      SQLiteBillingRepository.persist(invoice)
      return invoice
    })
  }
}

export const billingRepository: BillingRepository = sqliteAvailable()
  ? new SQLiteBillingRepository()
  : new InMemoryBillingRepository(inventoryRepository)
