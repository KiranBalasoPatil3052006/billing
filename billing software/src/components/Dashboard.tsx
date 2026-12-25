import KPICard from './KPICard'
import { useEffect, useState, type ReactNode } from 'react'
import RecentInvoices from './RecentInvoices'
import SalesChart from './SalesChart'
import InventorySummary from './InventorySummary'
import OutstandingPayments from './OutstandingPayments'
import QuickActions from './QuickActions'
import { billingService } from '../services/billingService'
import { purchaseService } from '../services/purchaseService'
import { inventoryService } from '../services/inventoryService'
import { customerService } from '../services/customerService'
import { supplierService } from '../services/supplierService'
import { accountingService } from '../services/accountingService'
import { parseBusinessDate } from '../services/reportService'
import { localDateISO } from '../shared/validation'
import { roundMoney } from '../domain/calculations'
import type { Invoice } from '../types/billing'
import type { PurchaseOrder } from '../types/purchases'
import type { StockItem } from '../types/inventory'
import type { Customer } from '../types/customers'
import type { Supplier } from '../types/suppliers'
import type { NavItem } from '../App'
import {
  IconAlert,
  IconBox,
  IconChart,
  IconClock,
  IconInvoice,
  IconRupee,
  IconTrendUp,
} from './ui/Icons'

interface Props {
  dataVersion?: number
  onNavigate?: (nav: NavItem) => void
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
  onQuickAction?: (action: string) => void
}

interface OverdueSummary {
  count: number
  totalAmount: number
  parties: string[]
}

interface DashboardKpi {
  label: string
  value: string
  sub: string
  emphasis: 'primary' | 'accent' | 'neutral'
  icon: ReactNode
  nav: NavItem
}

export interface DashboardSnapshot {
  invoices: Invoice[]
  purchases: PurchaseOrder[]
  products: StockItem[]
  customers: Customer[]
  suppliers: Supplier[]
  revenue: number
  receivables: number
  profit: number
}

const ZERO_KPIS: DashboardKpi[] = [
  { label: "Today's Sales", value: '₹0', sub: '0 transactions', emphasis: 'accent', icon: <IconRupee size={18} />, nav: 'billing' },
  { label: 'Total Revenue', value: '₹0.00L', sub: 'Sales revenue (all time)', emphasis: 'primary', icon: <IconTrendUp size={18} />, nav: 'accounts' },
  { label: 'Outstanding (Recv.)', value: '₹0', sub: '0 parties pending', emphasis: 'neutral', icon: <IconClock size={18} />, nav: 'customers' },
  { label: 'Total Stock Value', value: '₹0.00L', sub: '0 SKUs', emphasis: 'neutral', icon: <IconBox size={18} />, nav: 'inventory' },
  { label: 'Net Profit', value: '₹0.00L', sub: 'Income minus expenses', emphasis: 'primary', icon: <IconChart size={18} />, nav: 'accounts' },
  { label: 'Pending Invoices', value: '0', sub: '₹0 balance due', emphasis: 'accent', icon: <IconInvoice size={18} />, nav: 'billing' },
]

export default function Dashboard({ dataVersion = 0, onNavigate, onAction, onQuickAction }: Props) {
  const [metrics, setMetrics] = useState<DashboardKpi[]>(ZERO_KPIS)
  const [overdueSummary, setOverdueSummary] = useState<OverdueSummary | null>(null)
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null)

  useEffect(() => {
    let active = true
    // Load every table ONCE and fan out to all widgets (replaces 13 duplicate queries!)
    Promise.all([
      billingService.listInvoices(),
      purchaseService.listPurchases(),
      inventoryService.listProducts(),
      customerService.listCustomers(),
      supplierService.listSuppliers(),
    ])
      .then(([invoices, purchases, products, customers, suppliers]) => {
        if (!active) return
        const accounts = accountingService.listAccounts()
        const activeSales = invoices.filter(inv => inv.status !== 'cancelled' && inv.status !== 'draft')
        const receivables = accounts.find(a => a.name === 'Sundry Debtors')?.balance ?? 0
        const revenue = accounts.find(a => a.name === 'Sales Revenue')?.balance ?? 0
        const totalIncome = roundMoney(accounts.filter(a => a.type === 'income').reduce((s, a) => s + a.balance, 0))
        const totalExpenses = roundMoney(accounts.filter(a => a.type === 'expense').reduce((s, a) => s + a.balance, 0))
        const profit = roundMoney(totalIncome - totalExpenses)
        const stockValue = roundMoney(products.reduce((s, p) => s + p.stock * p.purchaseRate, 0))
        const pendingInvoices = activeSales.filter(inv => inv.balance > 0.009).length

        const todayStr = localDateISO()
        const todayInvoices = activeSales.filter(inv => localDateISO(parseBusinessDate(inv.date)) === todayStr)
        const todaySales = roundMoney(todayInvoices.reduce((s, inv) => s + inv.total, 0))
        const pendingCustomers = customers.filter(c => c.outstanding > 0.009)

        setSnapshot({ invoices, purchases, products, customers, suppliers, revenue, receivables, profit })

        setMetrics([
          {
            label: "Today's Sales",
            value: `₹${todaySales.toLocaleString('en-IN')}`,
            sub: `${todayInvoices.length} transaction${todayInvoices.length === 1 ? '' : 's'}`,
            emphasis: 'accent',
            icon: <IconRupee size={18} />,
            nav: 'billing',
          },
          {
            label: 'Total Revenue',
            value: `₹${(revenue / 100000).toFixed(2)}L`,
            sub: 'Sales revenue (all time)',
            emphasis: 'primary',
            icon: <IconTrendUp size={18} />,
            nav: 'accounts',
          },
          {
            label: 'Outstanding (Recv.)',
            value: `₹${receivables.toLocaleString('en-IN')}`,
            sub: `${pendingCustomers.length} part${pendingCustomers.length === 1 ? 'y' : 'ies'} pending`,
            emphasis: 'neutral',
            icon: <IconClock size={18} />,
            nav: 'customers',
          },
          {
            label: 'Total Stock Value',
            value: `₹${(stockValue / 100000).toFixed(2)}L`,
            sub: `${products.length} SKU${products.length === 1 ? '' : 's'}`,
            emphasis: 'neutral',
            icon: <IconBox size={18} />,
            nav: 'inventory',
          },
          {
            label: 'Net Profit',
            value: `₹${(profit / 100000).toFixed(2)}L`,
            sub: 'Income minus expenses',
            emphasis: 'primary',
            icon: <IconChart size={18} />,
            nav: 'accounts',
          },
          {
            label: 'Pending Invoices',
            value: String(pendingInvoices),
            sub: `₹${receivables.toLocaleString('en-IN')} balance due`,
            emphasis: 'accent',
            icon: <IconInvoice size={18} />,
            nav: 'billing',
          },
        ])

        if (pendingCustomers.length > 0 && receivables > 0) {
          setOverdueSummary({
            count: pendingCustomers.length,
            totalAmount: receivables,
            parties: pendingCustomers.map(c => c.name),
          })
        } else {
          setOverdueSummary(null)
        }
      })
      .catch(err => {
        if (active) onAction(err instanceof Error ? err.message : 'Unable to load dashboard metrics.', 'error')
      })
    return () => {
      active = false
    }
  }, [dataVersion, onAction])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 1400 }}>
      {overdueSummary && (
        <div
          className="ui-card"
          style={{
            background: 'var(--accent-soft)',
            borderColor: 'var(--accent-border)',
            borderLeft: '3px solid var(--primary)',
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <IconAlert size={16} style={{ color: 'var(--primary)', flexShrink: 0 }} />
          <div style={{ flex: 1, fontSize: 13, color: 'var(--foreground)' }}>
            <strong>
              {overdueSummary.count} party account{overdueSummary.count === 1 ? '' : 's'} with pending dues
            </strong>{' '}
            <span style={{ color: 'var(--secondary-foreground)' }} className="tabular-nums">
              · ₹{overdueSummary.totalAmount.toLocaleString('en-IN')} total due (
              {overdueSummary.parties.slice(0, 3).join(', ')}
              {overdueSummary.parties.length > 3 ? '...' : ''}).
            </span>
          </div>
          <button
            type="button"
            className="ui-btn ui-btn-navy"
            onClick={() => (onNavigate ? onNavigate('reports') : onAction('Opening receivables report', 'info'))}
            style={{ height: 30, padding: '0 12px', fontSize: 12 }}
          >
            View Receivables
          </button>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
        {metrics.map(kpi => (
          <KPICard
            key={kpi.label}
            label={kpi.label}
            value={kpi.value}
            sub={kpi.sub}
            emphasis={kpi.emphasis}
            icon={kpi.icon}
            onClick={() => (onNavigate ? onNavigate(kpi.nav) : onAction(`Viewing ${kpi.label}`, 'info'))}
          />
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 310px', gap: 20, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
          <SalesChart invoices={snapshot?.invoices} purchases={snapshot?.purchases} />
          <RecentInvoices invoices={snapshot?.invoices} onNavigate={onNavigate} onAction={onAction} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
            <InventorySummary items={snapshot?.products} onNavigate={onNavigate} onAction={onAction} />
            <OutstandingPayments
              customers={snapshot?.customers}
              suppliers={snapshot?.suppliers}
              invoices={snapshot?.invoices}
              purchases={snapshot?.purchases}
              onNavigate={onNavigate}
              onAction={onAction}
            />
          </div>
        </div>

        <QuickActions
          invoices={snapshot?.invoices}
          products={snapshot?.products}
          revenue={snapshot?.revenue}
          receivables={snapshot?.receivables}
          profit={snapshot?.profit}
          onNavigate={onNavigate}
          onAction={onAction}
          onQuickAction={onQuickAction}
        />
      </div>
    </div>
  )
}
