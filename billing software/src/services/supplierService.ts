import type { Supplier } from '../types/suppliers'
import { supplierRepository, type SupplierRepository } from './supplierRepository'
import { isValidEmail, isValidGstin, localDateISO } from '../shared/validation'
import { requirePermission } from './authService'

export interface CreateSupplierInput extends Partial<Supplier> {
  name: string
  phone: string
  contact: string
}

function validateSupplierFields(changes: Partial<Supplier>) {
  if (changes.name !== undefined && !changes.name.trim()) throw new Error('Supplier name is required.')
  if (changes.phone !== undefined && !changes.phone.trim()) throw new Error('Supplier phone is required.')
  if (changes.email && !isValidEmail(changes.email)) throw new Error('Enter a valid supplier email address.')
  if (changes.gstin && !isValidGstin(changes.gstin)) {
    throw new Error('Enter a valid 15-character GSTIN.')
  }
  if (changes.creditLimit !== undefined && (!Number.isFinite(changes.creditLimit) || changes.creditLimit < 0)) {
    throw new Error('Credit limit cannot be negative.')
  }
}

export class SupplierService {
  constructor(private readonly repository: SupplierRepository = supplierRepository) {}

  private nextId() {
    let highest = 0
    for (const s of this.repository.list()) {
      const match = s.id.match(/(\d+)$/)
      if (match) {
        const n = Number(match[1])
        if (Number.isFinite(n) && n > highest) highest = n
      }
    }
    return `S${String(highest + 1).padStart(3, '0')}`
  }

  async listSuppliers() {
    return this.repository.list()
  }

  async getSupplier(id: string) {
    return this.repository.get(id)
  }

  async searchSuppliers(query: string) {
    return this.repository.search(query)
  }

  async createSupplier(input: CreateSupplierInput) {
    requirePermission('suppliers.create')
    validateSupplierFields(input)
    const now = localDateISO()
    return this.repository.create({
      id: this.nextId(),
      name: input.name.trim(),
      phone: input.phone.trim(),
      contact: input.contact.trim(),
      altPhone: input.altPhone?.trim() || undefined,
      email: input.email?.trim() || undefined,
      address: input.address?.trim() ?? '',
      city: input.city?.trim() ?? '',
      state: input.state?.trim() ?? '',
      pincode: input.pincode?.trim() ?? '',
      gstin: input.gstin?.trim().toUpperCase() || undefined,
      pan: input.pan?.trim().toUpperCase() || undefined,
      category: input.category ?? 'other',
      status: input.status ?? 'active',
      creditLimit: input.creditLimit ?? 0,
      outstanding: input.outstanding ?? 0,
      totalPurchases: input.totalPurchases ?? 0,
      since: input.since ?? now,
      lastTransaction: input.lastTransaction ?? '—',
      paymentTerms: input.paymentTerms ?? 'Immediate',
      transactions: input.transactions ?? [],
      notes: input.notes?.trim() || undefined,
      bankName: input.bankName?.trim() || undefined,
      accountNumber: input.accountNumber?.trim() || undefined,
      ifsc: input.ifsc?.trim().toUpperCase() || undefined,
      upiId: input.upiId?.trim() || undefined,
    })
  }

  async updateSupplier(id: string, changes: Partial<Supplier>) {
    requirePermission('suppliers.edit')
    validateSupplierFields(changes)
    const sanitized: Partial<Supplier> = { ...changes }
    delete (sanitized as { id?: string }).id
    if (sanitized.gstin !== undefined) sanitized.gstin = sanitized.gstin.trim().toUpperCase() || undefined
    if (sanitized.pan !== undefined) sanitized.pan = sanitized.pan.trim().toUpperCase() || undefined
    if (sanitized.name !== undefined) sanitized.name = sanitized.name.trim()
    if (sanitized.phone !== undefined) sanitized.phone = sanitized.phone.trim()
    if (sanitized.email !== undefined) sanitized.email = sanitized.email.trim() || undefined
    if (sanitized.ifsc !== undefined) sanitized.ifsc = sanitized.ifsc.trim().toUpperCase() || undefined
    return this.repository.update(id, sanitized)
  }

  async setStatus(id: string, status: Supplier['status']) {
    return this.updateSupplier(id, { status })
  }
}

export const supplierService = new SupplierService()
