import type { PaymentMode } from '../domain/types'
import type { Invoice, InvoiceItem } from '../types/billing'
import { billingRepository, type BillingInvoiceInput } from './billingRepository'
import { inventoryService } from './inventoryService'
import { requirePermission } from './authService'

export interface BillingService {
  listInvoices(): Promise<Invoice[]>
  getInvoice(id: string): Promise<Invoice | null>
  createInvoice(input: BillingInvoiceInput): Promise<Invoice>
  updateInvoice(id: string, changes: Partial<Invoice>): Promise<Invoice>
  cancelInvoice(id: string): Promise<Invoice>
  recordPayment(id: string, amount: number, mode: PaymentMode): Promise<Invoice>
  searchProducts(query: string): Promise<InvoiceItem[]>
}

export const billingService: BillingService = {
  async listInvoices() {
    return billingRepository.listInvoices()
  },
  async getInvoice(id) {
    return billingRepository.getInvoice(id)
  },
  async createInvoice(input) {
    requirePermission('billing.create')
    return billingRepository.createInvoice(input)
  },
  async updateInvoice(id, changes) {
    requirePermission('billing.edit')
    return billingRepository.updateInvoice(id, changes)
  },
  async cancelInvoice(id) {
    requirePermission('billing.cancel')
    return billingRepository.cancelInvoice(id)
  },
  async recordPayment(id, amount, mode) {
    requirePermission('billing.receivePayment')
    return billingRepository.recordPayment(id, amount, mode)
  },
  async searchProducts(query) {
    return (await inventoryService.searchProducts(query)).map(item => ({
      id: item.id,
      productId: item.id,
      description: item.name,
      qty: 1,
      unit: item.unit,
      rate: item.sellingRate,
      gstPct: item.gstPct,
      amount: item.sellingRate,
    }))
  },
}
