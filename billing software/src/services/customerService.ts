import type { Customer, CustomerGroup } from '../types/customers'
import { customerRepository, type CustomerRepository } from './customerRepository'
import { isValidEmail, isValidGstin, localDateISO } from '../shared/validation'
import { requirePermission } from './authService'

export interface CreateCustomerInput extends Partial<Customer> {
  name: string
  phone: string
  contact: string
}

function validateCustomerFields(changes: Partial<Customer>) {
  if (changes.name !== undefined && !changes.name.trim()) throw new Error('Customer name is required.')
  if (changes.phone !== undefined && !changes.phone.trim()) throw new Error('Customer phone is required.')
  if (changes.email && !isValidEmail(changes.email)) throw new Error('Enter a valid customer email address.')
  if (changes.gstin && !isValidGstin(changes.gstin)) {
    throw new Error('Enter a valid 15-character GSTIN.')
  }
  if (changes.creditLimit !== undefined && (!Number.isFinite(changes.creditLimit) || changes.creditLimit < 0)) {
    throw new Error('Credit limit cannot be negative.')
  }
}

export class CustomerService {
  constructor(private readonly repository: CustomerRepository = customerRepository) {}

  private nextId() {
    let highest = 0
    for (const c of this.repository.list()) {
      const match = c.id.match(/(\d+)$/)
      if (match) {
        const n = Number(match[1])
        if (Number.isFinite(n) && n > highest) highest = n
      }
    }
    return `C${String(highest + 1).padStart(3, '0')}`
  }

  async listCustomers() {
    return this.repository.list()
  }

  async getCustomer(id: string) {
    return this.repository.get(id)
  }

  async searchCustomers(query: string) {
    return this.repository.search(query)
  }

  async createCustomer(input: CreateCustomerInput) {
    requirePermission('customers.create')
    validateCustomerFields(input)
    const now = localDateISO()
    return this.repository.create({
      id: this.nextId(),
      name: input.name.trim(),
      contact: input.contact.trim(),
      phone: input.phone.trim(),
      altPhone: input.altPhone?.trim() || undefined,
      email: input.email?.trim() || undefined,
      address: input.address?.trim() ?? '',
      city: input.city?.trim() ?? '',
      state: input.state?.trim() ?? '',
      pincode: input.pincode?.trim() ?? '',
      gstin: input.gstin?.trim().toUpperCase() || undefined,
      pan: input.pan?.trim().toUpperCase() || undefined,
      group: input.group ?? ('retail' as CustomerGroup),
      status: input.status ?? 'active',
      creditLimit: input.creditLimit ?? 0,
      outstanding: input.outstanding ?? 0,
      totalBusiness: input.totalBusiness ?? 0,
      since: input.since ?? now,
      lastTransaction: input.lastTransaction ?? '—',
      transactions: input.transactions ?? [],
      notes: input.notes?.trim() || undefined,
    })
  }

  async updateCustomer(id: string, changes: Partial<Customer>) {
    requirePermission('customers.edit')
    validateCustomerFields(changes)
    const sanitized: Partial<Customer> = { ...changes }
    delete (sanitized as { id?: string }).id
    if (sanitized.gstin !== undefined) sanitized.gstin = sanitized.gstin.trim().toUpperCase() || undefined
    if (sanitized.pan !== undefined) sanitized.pan = sanitized.pan.trim().toUpperCase() || undefined
    if (sanitized.name !== undefined) sanitized.name = sanitized.name.trim()
    if (sanitized.phone !== undefined) sanitized.phone = sanitized.phone.trim()
    if (sanitized.email !== undefined) sanitized.email = sanitized.email.trim() || undefined
    return this.repository.update(id, sanitized)
  }

  async setStatus(id: string, status: Customer['status']) {
    return this.updateCustomer(id, { status })
  }
}

export const customerService = new CustomerService()
