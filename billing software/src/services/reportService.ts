import { billingService } from './billingService'
import { purchaseService } from './purchaseService'
import { inventoryService } from './inventoryService'
import { customerService } from './customerService'
import { supplierService } from './supplierService'
import { accountingService } from './accountingService'
import { roundMoney } from '../domain/calculations'
import { localDateISO } from '../shared/validation'
import type { Invoice } from '../types/billing'
import type { PurchaseOrder } from '../types/purchases'

export type ReportRange = 'this-month' | 'last-month' | 'custom'

export interface CustomDateBounds {
  from?: string
  to?: string
}

export interface DateWindow {
  from: Date
  to: Date
}

export function parseBusinessDate(value: string): Date {
  const trimmed = String(value || '').trim()
  // Parse ISO YYYY-MM-DD in LOCAL time (avoids UTC midnight shifting IST dates backward!)
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (isoMatch) {
    return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]), 0, 0, 0, 0)
  }
  const displayMatch = trimmed.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/)
  if (displayMatch) {
    const parsedDisplay = new Date(`${displayMatch[2]} ${displayMatch[1]}, ${displayMatch[3]} 00:00:00`)
    if (!Number.isNaN(parsedDisplay.getTime())) return parsedDisplay
  }
  const parsed = new Date(trimmed)
  if (!Number.isNaN(parsed.getTime())) return parsed
  return new Date(0)
}

export function windowForRange(range: ReportRange, custom?: CustomDateBounds): DateWindow {
  const now = new Date()
  if (range === 'last-month') {
    const firstDayLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0)
    const lastDayLastMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999)
    return { from: firstDayLastMonth, to: lastDayLastMonth }
  }
  if (range === 'custom') {
    const fromDate = custom?.from ? parseBusinessDate(custom.from) : new Date(1900, 0, 1, 0, 0, 0, 0)
    const toBase = custom?.to ? parseBusinessDate(custom.to) : new Date(2999, 11, 31)
    const toDate = new Date(toBase.getFullYear(), toBase.getMonth(), toBase.getDate(), 23, 59, 59, 999)
    return { from: fromDate, to: toDate }
  }
  const firstDayThisMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0)
  const lastDayThisMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999)
  return { from: firstDayThisMonth, to: lastDayThisMonth }
}

function inWindow(date: string, range: ReportRange, custom?: CustomDateBounds) {
  const value = parseBusinessDate(date).getTime()
  const window = windowForRange(range, custom)
  return value >= window.from.getTime() && value <= window.to.getTime()
}

const activeInvoices = (invoices: Invoice[]) =>
  invoices.filter(invoice => invoice.status !== 'cancelled' && invoice.status !== 'draft')
const activePurchases = (purchases: PurchaseOrder[]) =>
  purchases.filter(
    purchase =>
      purchase.lifecycle === 'CONFIRMED' ||
      (purchase.lifecycle === undefined && purchase.status !== 'cancelled' && purchase.status !== 'pending')
  )

export const reportService = {
  async getSales(range: ReportRange, custom?: CustomDateBounds) {
    const invoices = activeInvoices(await billingService.listInvoices()).filter(invoice =>
      inWindow(invoice.date, range, custom)
    )
    const byDay = new Map<
      string,
      {
        date: string
        day: string
        transactions: number
        gross: number
        returns: number
        discounts: number
        net: number
        gst: number
      }
    >()
    for (const invoice of invoices) {
      const date = parseBusinessDate(invoice.date)
      const key = localDateISO(date)
      const row = byDay.get(key) ?? {
        date: invoice.date,
        day: date.toLocaleDateString('en-US', { weekday: 'short' }),
        transactions: 0,
        gross: 0,
        returns: 0,
        discounts: 0,
        net: 0,
        gst: 0,
      }
      row.transactions += 1
      row.gross += invoice.subtotal + invoice.gstAmount
      row.discounts += invoice.discount
      row.net += invoice.total
      row.gst += invoice.gstAmount
      byDay.set(key, row)
    }
    const daily = [...byDay.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, row]) => ({
        ...row,
        gross: roundMoney(row.gross),
        net: roundMoney(row.net),
        discounts: roundMoney(row.discounts),
        gst: roundMoney(row.gst),
      }))
    return {
      invoices,
      daily,
      total: roundMoney(invoices.reduce((sum, invoice) => sum + invoice.total, 0)),
      gst: roundMoney(invoices.reduce((sum, invoice) => sum + invoice.gstAmount, 0)),
      discounts: roundMoney(invoices.reduce((sum, invoice) => sum + invoice.discount, 0)),
    }
  },

  async getSalesByCustomer(range: ReportRange, custom?: CustomDateBounds) {
    const [invoices, customers] = await Promise.all([billingService.listInvoices(), customerService.listCustomers()])
    const grouped = new Map<
      string,
      { name: string; invoices: number; gross: number; discount: number; sales: number; paid: number; outstanding: number }
    >()
    for (const invoice of activeInvoices(invoices).filter(item => inWindow(item.date, range, custom))) {
      const groupKey = invoice.customerId ? `id:${invoice.customerId}` : `name:${invoice.customer.trim().toLowerCase()}`
      const row = grouped.get(groupKey) ?? {
        name: invoice.customer,
        invoices: 0,
        gross: 0,
        discount: 0,
        sales: 0,
        paid: 0,
        outstanding: 0,
      }
      row.invoices += 1
      row.gross += invoice.subtotal + invoice.gstAmount
      row.discount += invoice.discount
      row.sales += invoice.total
      row.paid += invoice.paid
      row.outstanding += invoice.balance
      grouped.set(groupKey, row)
    }
    return {
      customers,
      rows: [...grouped.values()]
        .sort((a, b) => b.sales - a.sales)
        .map(row => ({
          ...row,
          gross: roundMoney(row.gross),
          discount: roundMoney(row.discount),
          sales: roundMoney(row.sales),
          paid: roundMoney(row.paid),
          outstanding: roundMoney(row.outstanding),
        })),
    }
  },

  async getReceivables(range: ReportRange, custom?: CustomDateBounds) {
    const window = windowForRange(range, custom)
    const now = new Date()
    const asOf = window.to.getTime() < now.getTime() ? window.to : now
    // Include ALL unpaid invoices dated on or before `window.to` (including older overdue invoices!)
    const invoices = activeInvoices(await billingService.listInvoices()).filter(
      invoice => parseBusinessDate(invoice.date).getTime() <= window.to.getTime() && invoice.balance > 0.009
    )

    const grouped = new Map<
      string,
      { name: string; b0_30: number; b31_60: number; b61_90: number; b90p: number; total: number; lastPayment: string }
    >()

    for (const invoice of invoices) {
      const groupKey = invoice.customerId ? `id:${invoice.customerId}` : `name:${invoice.customer.trim().toLowerCase()}`
      const row = grouped.get(groupKey) ?? {
        name: invoice.customer,
        b0_30: 0,
        b31_60: 0,
        b61_90: 0,
        b90p: 0,
        total: 0,
        lastPayment: '—',
      }
      const refDate = parseBusinessDate(invoice.date)
      const ageDays = Math.max(0, Math.floor((asOf.getTime() - refDate.getTime()) / (1000 * 60 * 60 * 24)))
      const bal = roundMoney(invoice.balance)
      if (ageDays <= 30) row.b0_30 = roundMoney(row.b0_30 + bal)
      else if (ageDays <= 60) row.b31_60 = roundMoney(row.b31_60 + bal)
      else if (ageDays <= 90) row.b61_90 = roundMoney(row.b61_90 + bal)
      else row.b90p = roundMoney(row.b90p + bal)
      row.total = roundMoney(row.total + bal)

      const lastPayDate = invoice.payments?.at(-1)?.date
      if (lastPayDate && (row.lastPayment === '—' || lastPayDate > row.lastPayment)) {
        row.lastPayment = lastPayDate
      }
      grouped.set(groupKey, row)
    }

    const rows = [...grouped.values()].sort((a, b) => b.total - a.total)
    return { rows, total: roundMoney(rows.reduce((sum, row) => sum + row.total, 0)) }
  },

  async getGST(range: ReportRange, custom?: CustomDateBounds) {
    const [sales, purchases] = await Promise.all([billingService.listInvoices(), purchaseService.listPurchases()])
    const output = activeInvoices(sales).filter(item => inWindow(item.date, range, custom))
    const input = activePurchases(purchases).filter(item => inWindow(item.date, range, custom))
    const outputGST = roundMoney(output.reduce((sum, invoice) => sum + invoice.gstAmount, 0))
    const inputGST = roundMoney(input.reduce((sum, purchase) => sum + purchase.gstAmount, 0))
    const outputCgst = roundMoney(outputGST / 2)
    const outputSgst = roundMoney(outputGST - outputCgst)
    return {
      taxableSales: roundMoney(output.reduce((sum, invoice) => sum + Math.max(0, invoice.subtotal - invoice.discount), 0)),
      outputGST,
      outputCgst,
      outputSgst,
      taxablePurchases: roundMoney(
        input.reduce((sum, purchase) => sum + Math.max(0, purchase.subtotal - purchase.discount), 0)
      ),
      inputGST,
      netGSTPayable: roundMoney(outputGST - inputGST),
    }
  },

  async getDashboard() {
    const [sales, products, lowStock, customers, suppliers] = await Promise.all([
      billingService.listInvoices(),
      inventoryService.listProducts(),
      inventoryService.getLowStockProducts(),
      customerService.listCustomers(),
      supplierService.listSuppliers(),
    ])
    const activeSales = activeInvoices(sales)
    const accounts = accountingService.listAccounts()
    const receivables = accounts.find(account => account.name === 'Sundry Debtors')?.balance ?? 0
    const payables = accounts.find(account => account.name === 'Sundry Creditors')?.balance ?? 0
    const totalIncome = roundMoney(
      accounts.filter(account => account.type === 'income').reduce((sum, account) => sum + account.balance, 0)
    )
    const revenue = accounts.find(account => account.name === 'Sales Revenue')?.balance ?? 0
    const expenses = roundMoney(
      accounts.filter(account => account.type === 'expense').reduce((sum, account) => sum + account.balance, 0)
    )
    const todayStr = localDateISO()
    const todayInvoices = activeSales.filter(invoice => localDateISO(parseBusinessDate(invoice.date)) === todayStr)
    return {
      todaySales: roundMoney(todayInvoices.reduce((sum, invoice) => sum + invoice.total, 0)),
      todayTransactions: todayInvoices.length,
      revenue,
      receivables,
      payables,
      profit: roundMoney(totalIncome - expenses),
      pendingInvoices: activeSales.filter(invoice => invoice.balance > 0.009).length,
      stockValue: roundMoney(products.reduce((sum, product) => sum + product.stock * product.purchaseRate, 0)),
      products,
      lowStock,
      customers,
      suppliers,
    }
  },
}
