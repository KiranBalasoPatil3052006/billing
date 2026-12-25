import { sqliteAvailable, sqlExecute, sqlQuery, parseJson, json } from '../persistence/sqliteHelpers'

export interface CompanySettings {
  name: string
  ownerName: string
  businessType: string
  gstin: string
  pan: string
  phone: string
  altPhone: string
  email: string
  website: string
  address: string
  city: string
  state: string
  pincode: string
}

export interface InvoiceSettings {
  prefix: string
  nextNumber: number
  dueDays: number
  terms: string
  showLogo: boolean
  showBankDetails: boolean
  showSignature: boolean
  defaultNotes: string
}

export interface TaxSettings {
  gstEnabled: boolean
  defaultRate: number
  gstType: 'Regular' | 'Composition'
  stateCode: string
  gstin: string
  enableIgst: boolean
}

export interface PaymentSettings {
  enableCash: boolean
  enableUpi: boolean
  enableBankTransfer: boolean
  enableCard: boolean
  enableCheque: boolean
  bankName: string
  accountHolder: string
  accountNumber: string
  ifsc: string
  branch: string
  upiId: string
}

export interface NotificationSettings {
  lowStockAlerts: boolean
  overdueInvoiceAlerts: boolean
  dailySummary: boolean
  paymentReceivedAlerts: boolean
  backupReminders: boolean
}

export const DEFAULT_COMPANY_SETTINGS: CompanySettings = {
  name: 'Murali Traders',
  ownerName: '',
  businessType: 'Pipes & Tubes Trading',
  gstin: '',
  pan: '',
  phone: '',
  altPhone: '',
  email: '',
  website: '',
  address: '',
  city: '',
  state: 'Telangana',
  pincode: '',
}

export const DEFAULT_INVOICE_SETTINGS: InvoiceSettings = {
  prefix: 'INV-',
  nextNumber: 1001,
  dueDays: 30,
  terms: 'Goods once sold will not be taken back. Interest @ 18% p.a. will be charged on overdue invoices.',
  showLogo: true,
  showBankDetails: true,
  showSignature: true,
  defaultNotes: 'Thank you for your business!',
}

export const DEFAULT_TAX_SETTINGS: TaxSettings = {
  gstEnabled: true,
  defaultRate: 18,
  gstType: 'Regular',
  stateCode: '36',
  gstin: '',
  enableIgst: true,
}

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  enableCash: true,
  enableUpi: true,
  enableBankTransfer: true,
  enableCard: false,
  enableCheque: true,
  bankName: '',
  accountHolder: 'Murali Traders',
  accountNumber: '',
  ifsc: '',
  branch: '',
  upiId: '',
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  lowStockAlerts: true,
  overdueInvoiceAlerts: true,
  dailySummary: false,
  paymentReceivedAlerts: true,
  backupReminders: true,
}

const memoryStore = new Map<string, unknown>()

export const settingsService = {
  get<T>(key: string, fallback: T): T {
    if (sqliteAvailable()) {
      const row = sqlQuery<{ value_json: string }>('SELECT value_json FROM settings WHERE key = ?', [key])[0]
      if (!row) return fallback
      const parsed = parseJson<Partial<T>>(row.value_json, {})
      return typeof fallback === 'object' && fallback !== null && !Array.isArray(fallback)
        ? { ...fallback, ...parsed }
        : (parseJson<T>(row.value_json, fallback))
    }
    if (memoryStore.has(key)) return memoryStore.get(key) as T
    return fallback
  },
  set<T>(key: string, value: T): T {
    if (sqliteAvailable()) {
      sqlExecute(
        'INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at',
        [key, json(value), new Date().toISOString()]
      )
    } else {
      memoryStore.set(key, value)
    }
    return value
  },
  getCompany(): CompanySettings {
    return this.get('company', DEFAULT_COMPANY_SETTINGS)
  },
  saveCompany(settings: CompanySettings) {
    return this.set('company', settings)
  },
  getInvoice(): InvoiceSettings {
    return this.get('invoice', DEFAULT_INVOICE_SETTINGS)
  },
  saveInvoice(settings: InvoiceSettings) {
    return this.set('invoice', settings)
  },
  getTax(): TaxSettings {
    return this.get('tax', DEFAULT_TAX_SETTINGS)
  },
  saveTax(settings: TaxSettings) {
    return this.set('tax', settings)
  },
  getPayments(): PaymentSettings {
    return this.get('payments', DEFAULT_PAYMENT_SETTINGS)
  },
  savePayments(settings: PaymentSettings) {
    return this.set('payments', settings)
  },
  getNotifications(): NotificationSettings {
    return this.get('notifications', DEFAULT_NOTIFICATION_SETTINGS)
  },
  saveNotifications(settings: NotificationSettings) {
    return this.set('notifications', settings)
  },
}
