import assert from 'node:assert/strict'
import { test } from 'node:test'
import { InMemoryInventoryRepository } from './inventoryRepository'
import { InMemoryBillingRepository } from './billingRepository'

const product = {
  id: 'ITM-001', name: 'Paracetamol 500mg Tablets', sku: 'MED-PARA-500', category: 'medicine' as const,
  brand: 'Cipla', unit: 'strips' as const, purchaseRate: 18, sellingRate: 24, mrp: 28, gstPct: 12,
  stock: 10, minStock: 5, maxStock: 20, location: 'Rack A-1', lastUpdated: '2026-08-16', supplier: 'Test Supplier', status: 'active' as const,
}

test('looks up and searches products through the inventory repository', () => {
  const repository = new InMemoryInventoryRepository([product])
  assert.equal(repository.getProduct(product.id)?.sku, product.sku)
  assert.equal(repository.searchProducts('para')[0].id, product.id)
  assert.equal(repository.searchProducts('MED-PARA')[0].id, product.id)
})

test('increases and decreases stock while creating movements', () => {
  const repository = new InMemoryInventoryRepository([product])
  repository.adjustStock(product.id, { type: 'add', quantity: 5, reason: 'Purchase' })
  repository.adjustStock(product.id, { type: 'remove', quantity: 3, reason: 'Sale' })
  assert.equal(repository.getStockQuantity(product.id), 12)
  assert.deepEqual(repository.listStockMovements(product.id).map(movement => movement.quantity), [-3, 5])
})

test('supports stock adjustments and rejects invalid or insufficient quantities', () => {
  const repository = new InMemoryInventoryRepository([product])
  repository.adjustStock(product.id, { type: 'set', quantity: 4, reason: 'Physical Count' })
  assert.equal(repository.getStockQuantity(product.id), 4)
  assert.throws(() => repository.adjustStock(product.id, { type: 'remove', quantity: 5, reason: 'Damage' }), /Insufficient stock/)
  assert.throws(() => repository.adjustStock(product.id, { type: 'add', quantity: 0, reason: 'Invalid' }), /greater than zero/)
  assert.throws(() => repository.adjustStock(product.id, { type: 'add', quantity: -1, reason: 'Invalid' }), /greater than zero/)
})

test('detects low-stock products from each product minimum threshold', () => {
  const repository = new InMemoryInventoryRepository([product, { ...product, id: 'ITM-002', stock: 2 }])
  assert.deepEqual(repository.getLowStockProducts().map(item => item.id), ['ITM-002'])
})

test('billing and inventory share authoritative stock and cancellation is idempotent', () => {
  const inventory = new InMemoryInventoryRepository([product])
  const billing = new InMemoryBillingRepository(inventory)
  const invoice = billing.createInvoice({
    customerName: 'Test Customer', date: '2026-08-16', paymentMode: 'Cash', discount: 0,
    items: [{ id: product.id, description: product.name, qty: 2, unit: product.unit, rate: product.sellingRate, gstPct: product.gstPct, amount: 48 }],
  })
  assert.equal(inventory.getStockQuantity(product.id), 8)
  billing.cancelInvoice(invoice.id)
  assert.equal(inventory.getStockQuantity(product.id), 10)
  billing.cancelInvoice(invoice.id)
  assert.equal(inventory.listStockMovements(product.id).filter(movement => movement.reference === invoice.id).length, 2)
})
