import type { Invoice, InvoiceItem } from '../types/billing'
import type { StockItem } from '../types/inventory'
import type { PurchaseOrder } from '../types/purchases'
import type { Customer } from '../types/customers'
import type { Supplier } from '../types/suppliers'
import type { Account } from '../types/accounts'
import type { AsyncState } from '../shared/asyncState'
import type { EntityId, PaymentMode } from '../domain/types'

export interface CreateInvoiceInput {
  customerId?: EntityId
  customerName: string
  date: string
  dueDate?: string
  paymentMode: PaymentMode
  items: InvoiceItem[]
  discount: number
  notes?: string
}

export interface CreatePurchaseInput {
  supplierId?: EntityId
  supplierName: string
  date: string
  expectedDate?: string
  paymentMode: PaymentMode
  items: PurchaseOrder['items']
  discount: number
  notes?: string
  reference?: string
}

export interface BillingService {
  listInvoices(): Promise<Invoice[]>
  createInvoice(input: CreateInvoiceInput): Promise<Invoice>
  getInvoice(id: EntityId): Promise<Invoice | null>
}

export interface InventoryService {
  listItems(): Promise<StockItem[]>
  getItem(id: EntityId): Promise<StockItem | null>
  adjustStock(id: EntityId, quantity: number, reason: string): Promise<StockItem>
  getStockQuantity(id: EntityId): Promise<number>
  getLowStockProducts(): Promise<StockItem[]>
}

export interface PurchasesService {
  listPurchases(): Promise<PurchaseOrder[]>
  createPurchase(input: CreatePurchaseInput): Promise<PurchaseOrder>
  getPurchase(id: EntityId): Promise<PurchaseOrder | null>
  confirmPurchase(id: EntityId): Promise<PurchaseOrder>
  cancelPurchase(id: EntityId): Promise<PurchaseOrder>
}

export interface CustomersService {
  listCustomers(): Promise<Customer[]>
  getCustomer(id: EntityId): Promise<Customer | null>
}

export interface SuppliersService {
  listSuppliers(): Promise<Supplier[]>
  getSupplier(id: EntityId): Promise<Supplier | null>
}

export interface AccountsService {
  listAccounts(): Promise<Account[]>
}

export interface ReportsService {
  getReport(id: string, from: string, to: string): Promise<unknown>
}

export interface UsersService {
  listUsers(): Promise<unknown[]>
}

export interface ServiceResult<T> {
  state: AsyncState<T>
}
