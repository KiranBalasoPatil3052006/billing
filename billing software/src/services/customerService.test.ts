import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { InMemoryCustomerRepository } from './customerRepository'
import { CustomerService } from './customerService'
import { authService } from './authService'

before(async () => {
  if (!authService.hasPermission('customers.create')) {
    const name = `cust-admin-${Date.now()}`
    if (!authService.hasOwner()) {
      await authService.createFirstOwner({ username: name, displayName: 'Cust Admin', email: `${name}@example.com`, password: 'password123' })
    }
    await authService.login(name, 'password123')
  }
})

const base = { name: 'Test Customer', contact: 'Test Person', phone: '+91 90000 00000', email: 'test@example.com', creditLimit: 50000 }

test('creates, retrieves and searches customers through the service', async () => {
  const service = new CustomerService(new InMemoryCustomerRepository([]))
  const customer = await service.createCustomer(base)
  assert.equal((await service.getCustomer(customer.id))?.name, 'Test Customer')
  assert.equal((await service.searchCustomers('90000'))[0].id, customer.id)
})

test('validates duplicate and invalid customer data and supports status changes', async () => {
  const service = new CustomerService(new InMemoryCustomerRepository([]))
  await service.createCustomer(base)
  await assert.rejects(() => service.createCustomer(base), /already exists/)
  await assert.rejects(() => service.createCustomer({ ...base, name: 'Bad', phone: '+91 90000 00001', email: 'bad' }), /valid customer email/)
  await assert.rejects(() => service.createCustomer({ ...base, name: 'BadGst', phone: '+91 90000 00002', gstin: '36INVALID123' }), /valid 15-character GSTIN/)
  const created = (await service.listCustomers())[0]
  await service.setStatus(created.id, 'inactive')
  assert.equal((await service.getCustomer(created.id))?.status, 'inactive')
})
