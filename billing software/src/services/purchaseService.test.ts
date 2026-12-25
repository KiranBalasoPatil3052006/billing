import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { InMemoryInventoryRepository } from './inventoryRepository'
import { InMemoryPurchaseRepository } from './purchaseRepository'
import { InMemorySupplierRepository } from './supplierRepository'
import { PurchaseService } from './purchaseService'
import { authService } from './authService'

async function ensureAdminSession() {
  if (authService.hasPermission('purchases.create')) return
  const name = `po-admin-${Date.now()}`
  if (!authService.hasOwner()) {
    await authService.createFirstOwner({ username: name, displayName: 'PO Admin', email: `${name}@example.com`, password: 'password123' })
  }
  await authService.login(name, 'password123')
}

const supplier = {
  id: 'S001',
  name: 'Hindustan Unilever Ltd',
  contact: 'Rajesh',
  phone: '9876543210',
  address: 'Industrial Area',
  city: 'Hyderabad',
  state: 'Telangana',
  pincode: '500001',
  category: 'fmcg' as const,
  status: 'active' as const,
  creditLimit: 100000,
  outstanding: 0,
  totalPurchases: 0,
  since: '2026-01-01',
  lastTransaction: '—',
  paymentTerms: 'Net 30 days',
  transactions: [],
}

const product = {
  id: 'ITM-001', name: 'Test Product', sku: 'TEST-001', category: 'grocery' as const,
  brand: 'Test', unit: 'pcs' as const, purchaseRate: 10, sellingRate: 15, mrp: 20, gstPct: 18,
  stock: 5, minStock: 1, maxStock: 100, location: 'A-1', lastUpdated: '2026-08-16',
  supplier: 'Hindustan Unilever Ltd', status: 'active' as const,
}

function createService() {
  return new PurchaseService(
    new InMemoryPurchaseRepository([]),
    new InMemoryInventoryRepository([product]),
    new InMemorySupplierRepository([supplier]),
  )
}

const input = {
  supplierName: 'Hindustan Unilever Ltd', date: '2026-08-16', paymentMode: 'Credit' as const,
  discount: 10, items: [{ id: 'line-1', name: product.name, qty: 10, unit: 'pcs', rate: 10, gstPct: 18, amount: 100 }],
}

before(async () => {
  await ensureAdminSession()
})

test('creates a validated purchase with shared subtotal, GST and grand total calculations', async () => {
  const purchase = await createService().createPurchase(input)
  assert.equal(purchase.subtotal, 100)
  assert.equal(purchase.gstAmount, 18)
  assert.equal(purchase.total, 108)
  assert.equal(purchase.discount, 10)
  assert.equal(purchase.lifecycle, 'DRAFT')
  assert.equal(purchase.paid, 0)
  assert.equal(purchase.balance, 108)
  assert.equal(purchase.items[0].productId, product.id)
})

test('confirms once, increases inventory and creates one purchase movement', async () => {
  const inventory = new InMemoryInventoryRepository([product])
  const repository = new InMemoryPurchaseRepository([])
  const purchaseService = new PurchaseService(repository, inventory, new InMemorySupplierRepository([supplier]))
  const purchase = await purchaseService.createPurchase({ ...input, discount: 0 })
  await purchaseService.confirmPurchase(purchase.id)
  await purchaseService.confirmPurchase(purchase.id)
  assert.equal(inventory.getStockQuantity(product.id), 15)
  assert.equal(inventory.listStockMovements(product.id).filter(movement => movement.reference === purchase.id).length, 1)
})

test('cancels a confirmed purchase once and reverses its stock effect', async () => {
  const inventory = new InMemoryInventoryRepository([product])
  const repository = new InMemoryPurchaseRepository([])
  const purchaseService = new PurchaseService(repository, inventory, new InMemorySupplierRepository([supplier]))
  const purchase = await purchaseService.createPurchase(input)
  await purchaseService.confirmPurchase(purchase.id)
  await purchaseService.cancelPurchase(purchase.id)
  await purchaseService.cancelPurchase(purchase.id)
  assert.equal(inventory.getStockQuantity(product.id), 5)
  assert.equal(inventory.listStockMovements(product.id).filter(movement => movement.reference === purchase.id).length, 2)
})

test('rejects invalid supplier, product, quantity and rate', async () => {
  const purchaseService = createService()
  await assert.rejects(() => purchaseService.createPurchase({ ...input, supplierName: 'Unknown Supplier' }), /active supplier/)
  await assert.rejects(() => purchaseService.createPurchase({ ...input, items: [{ ...input.items[0], name: 'Missing' }] }), /not found/)
  await assert.rejects(() => purchaseService.createPurchase({ ...input, items: [{ ...input.items[0], qty: 0 }] }), /greater than zero/)
  await assert.rejects(() => purchaseService.createPurchase({ ...input, items: [{ ...input.items[0], rate: 0 }] }), /greater than zero/)
})
