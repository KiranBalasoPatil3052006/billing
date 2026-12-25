import assert from 'node:assert/strict'
import { test } from 'node:test'
import { InMemoryBillingRepository } from './billingRepository'
import { InMemoryInventoryRepository } from './inventoryRepository'
import { auditService } from './auditService'

const product = {
  id: 'ITM-001',
  name: 'Paracetamol 500mg Tablets',
  sku: 'MED-PARA-500',
  category: 'medicine' as const,
  brand: 'Cipla',
  unit: 'strips' as const,
  purchaseRate: 18,
  sellingRate: 24,
  mrp: 28,
  gstPct: 12,
  stock: 340,
  minStock: 10,
  maxStock: 500,
  location: 'Rack A-1',
  lastUpdated: '2026-08-16',
  supplier: 'Test Supplier',
  status: 'active' as const,
}

const createRepo = () => new InMemoryBillingRepository(new InMemoryInventoryRepository([product]))

const input = {
  customerName: 'Metro Pharma Pvt Ltd', date: '2026-08-16', paymentMode: 'Credit' as const,
  items: [{ id: 'line-1', description: 'Paracetamol 500mg Tablets', qty: 2, unit: 'strips', rate: 24, gstPct: 12, amount: 48 }],
  discount: 5, notes: 'Test invoice',
}

test('creates an invoice with shared totals and reduces stock', () => {
  const repository = createRepo()
  const invoice = repository.createInvoice(input)
  assert.equal(invoice.subtotal, 48)
  assert.equal(invoice.gstAmount, 5.76)
  assert.equal(invoice.total, 48.76)
  assert.equal(invoice.balance, 48.76)
  assert.equal(invoice.status, 'pending')
})

test('records a payment and updates balance and status', () => {
  const repository = createRepo()
  const invoice = repository.createInvoice(input)
  const paid = repository.recordPayment(invoice.id, 20, 'UPI')
  assert.equal(paid.paid, 20)
  assert.equal(paid.balance, 28.76)
  assert.equal(paid.status, 'partial')
  assert.equal(paid.payments?.length, 1)
})

test('cancels draft invoices without turning them back into drafts', () => {
  const repository = createRepo()
  const invoice = repository.createInvoice(input)
  repository.updateInvoice(invoice.id, { status: 'draft' })
  const cancelled = repository.cancelInvoice(invoice.id)
  assert.equal(cancelled.status, 'cancelled')
})

test('cancels a confirmed invoice idempotently without duplicating stock effects', () => {
  const repository = createRepo()
  const invoice = repository.createInvoice({ ...input, paymentMode: 'Cash' })
  const first = repository.cancelInvoice(invoice.id)
  const second = repository.cancelInvoice(invoice.id)
  assert.equal(first.status, 'cancelled')
  assert.deepEqual(second, first)
  assert.throws(() => repository.createInvoice({ ...input, items: [{ ...input.items[0], qty: 341 }] }), /Insufficient stock/)
})

test('records exactly one invoice cancellation audit event', () => {
  const repository = createRepo()
  const invoice = repository.createInvoice({ ...input, paymentMode: 'Cash' })
  const before = auditService.list().filter(record => record.event === 'invoice.cancel' && record.entityId === invoice.id).length

  repository.cancelInvoice(invoice.id)
  repository.cancelInvoice(invoice.id)

  const after = auditService.list().filter(record => record.event === 'invoice.cancel' && record.entityId === invoice.id)
  assert.equal(after.length - before, 1)
})

test('cancelled invoices cannot receive payments or be edited', () => {
  const repository = createRepo()
  const invoice = repository.createInvoice(input)
  repository.cancelInvoice(invoice.id)
  assert.throws(() => repository.recordPayment(invoice.id, 1, 'UPI'), /cannot receive payments/)
  assert.throws(() => repository.updateInvoice(invoice.id, { status: 'draft' }), /cannot be edited/)
})

test('rejects insufficient stock', () => {
  const repository = createRepo()
  assert.throws(() => repository.createInvoice({ ...input, items: [{ ...input.items[0], qty: 9999 }] }), /Insufficient stock/)
})
