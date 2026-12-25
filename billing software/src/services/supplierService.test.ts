import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { InMemorySupplierRepository } from './supplierRepository'
import { SupplierService } from './supplierService'
import { authService } from './authService'

before(async () => {
  if (!authService.hasPermission('suppliers.create')) {
    const name = `sup-admin-${Date.now()}`
    if (!authService.hasOwner()) {
      await authService.createFirstOwner({ username: name, displayName: 'Sup Admin', email: `${name}@example.com`, password: 'password123' })
    }
    await authService.login(name, 'password123')
  }
})

const base = { name: 'Test Supplier', contact: 'Test Person', phone: '+91 91111 00000', email: 'supplier@example.com' }

test('creates, retrieves and searches suppliers through the service', async () => {
  const service = new SupplierService(new InMemorySupplierRepository([]))
  const supplier = await service.createSupplier(base)
  assert.equal((await service.getSupplier(supplier.id))?.name, 'Test Supplier')
  assert.equal((await service.searchSuppliers('91111'))[0].id, supplier.id)
})

test('validates duplicate and invalid supplier data and supports status changes', async () => {
  const service = new SupplierService(new InMemorySupplierRepository([]))
  await service.createSupplier(base)
  await assert.rejects(() => service.createSupplier(base), /already exists/)
  await assert.rejects(() => service.createSupplier({ ...base, name: 'Bad', phone: '+91 91111 00001', gstin: 'bad' }), /valid 15-character GSTIN/)
  const created = (await service.listSuppliers())[0]
  await service.setStatus(created.id, 'inactive')
  assert.equal((await service.getSupplier(created.id))?.status, 'inactive')
})
