import { useState, useEffect, useRef } from 'react'
import type { NavItem } from '../App'
import { inventoryService } from '../services/inventoryService'
import { billingService } from '../services/billingService'
import { customerService } from '../services/customerService'
import { supplierService } from '../services/supplierService'
import { IconBell, IconCalendar, IconPlus, IconSearch } from './ui/Icons'

const PAGE_TITLES: Record<NavItem, string> = {
  dashboard: 'Dashboard',
  billing: 'Billing & Invoicing',
  inventory: 'Inventory Management',
  purchases: 'Purchase Management',
  customers: 'Customer Directory',
  suppliers: 'Supplier Management',
  accounts: 'Accounts & Ledger',
  reports: 'Reports & Analytics',
  employees: 'Employee Management',
  settings: 'System Settings',
}

interface SearchHit {
  id: string
  label: string
  sub: string
  nav: NavItem
  tag: string
}

function currentIndianFY(): string {
  const now = new Date()
  const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1
  const endShort = String((startYear + 1) % 100).padStart(2, '0')
  return `FY ${startYear}–${endShort}`
}

interface Props {
  activeNav: NavItem
  dataVersion?: number
  onNavigate?: (nav: NavItem) => void
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
  onQuickAction?: (action: string) => void
}

export default function TopNav({ activeNav, dataVersion = 0, onNavigate, onAction, onQuickAction }: Props) {
  const [searchVal, setSearchVal] = useState('')
  const [searchHits, setSearchHits] = useState<SearchHit[]>([])
  const [searchOpen, setSearchOpen] = useState(false)
  const [alertCount, setAlertCount] = useState(0)
  const [lowStockCount, setLowStockCount] = useState(0)
  const [pendingInvoiceCount, setPendingInvoiceCount] = useState(0)
  const searchBoxRef = useRef<HTMLDivElement>(null)

  const today = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })

  useEffect(() => {
    let active = true
    Promise.all([inventoryService.getLowStockProducts(), billingService.listInvoices()])
      .then(([lowStock, invoices]) => {
        if (!active) return
        const pending = invoices.filter(
          inv => inv.status !== 'cancelled' && inv.status !== 'draft' && inv.balance > 0.009
        ).length
        setLowStockCount(lowStock.length)
        setPendingInvoiceCount(pending)
        setAlertCount(lowStock.length + pending)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [activeNav, dataVersion])

  useEffect(() => {
    const q = searchVal.trim().toLowerCase()
    if (!q) {
      setSearchHits([])
      return
    }
    let active = true
    const timer = window.setTimeout(() => {
      Promise.all([
        billingService.listInvoices(),
        inventoryService.searchProducts(q),
        customerService.searchCustomers(q),
        supplierService.searchSuppliers(q),
      ])
        .then(([invoices, products, customers, suppliers]) => {
          if (!active) return
          const hits: SearchHit[] = []
          for (const inv of invoices.filter(i => i.id.toLowerCase().includes(q) || i.customer.toLowerCase().includes(q)).slice(0, 4)) {
            hits.push({ id: `inv-${inv.id}`, label: `${inv.id} · ${inv.customer}`, sub: `₹${inv.total.toLocaleString('en-IN')}`, nav: 'billing', tag: 'Invoice' })
          }
          for (const p of products.slice(0, 4)) {
            hits.push({ id: `prd-${p.id}`, label: p.name, sub: `${p.sku} · Stock: ${p.stock}`, nav: 'inventory', tag: 'Item' })
          }
          for (const c of customers.slice(0, 3)) {
            hits.push({ id: `cus-${c.id}`, label: c.name, sub: c.phone, nav: 'customers', tag: 'Customer' })
          }
          for (const s of suppliers.slice(0, 3)) {
            hits.push({ id: `sup-${s.id}`, label: s.name, sub: s.phone, nav: 'suppliers', tag: 'Supplier' })
          }
          setSearchHits(hits)
        })
        .catch(() => {})
    }, 150)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [searchVal])

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false)
      }
    }
    window.addEventListener('mousedown', onMouseDown)
    return () => window.removeEventListener('mousedown', onMouseDown)
  }, [])

  return (
    <header
      style={{
        height: 60,
        background: 'var(--surface)',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: '0 24px',
        flexShrink: 0,
      }}
    >
      {/* Page Title */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--primary)', lineHeight: 1.2, letterSpacing: '-0.01em' }}>
          {PAGE_TITLES[activeNav]}
        </div>
        <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 1 }}>{today}</div>
      </div>

      {/* Global Search */}
      <div ref={searchBoxRef} style={{ position: 'relative', width: 270 }}>
        <IconSearch
          size={15}
          style={{
            position: 'absolute',
            left: 11,
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--muted-foreground)',
            pointerEvents: 'none',
          }}
        />
        <input
          aria-label="Global search"
          className="ui-input"
          value={searchVal}
          onChange={e => {
            setSearchVal(e.target.value)
            setSearchOpen(true)
          }}
          onFocus={() => {
            if (searchVal.trim()) setSearchOpen(true)
          }}
          onKeyDown={e => {
            if (e.key === 'Escape') {
              setSearchOpen(false)
              setSearchVal('')
            }
          }}
          placeholder="Search invoices, items, parties..."
          style={{ paddingLeft: 34, background: 'var(--background)' }}
        />
        {searchOpen && searchVal.trim() && (
          <div
            role="listbox"
            style={{
              position: 'absolute',
              top: 42,
              left: 0,
              right: 0,
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              boxShadow: 'var(--shadow-lg)',
              zIndex: 500,
              maxHeight: 320,
              overflowY: 'auto',
            }}
          >
            {searchHits.length === 0 ? (
              <div style={{ padding: '14px', fontSize: 13, color: 'var(--muted-foreground)', textAlign: 'center' }}>
                No matching records found.
              </div>
            ) : (
              searchHits.map((hit, i) => (
                <button
                  key={hit.id}
                  type="button"
                  className="ui-row"
                  onClick={() => {
                    onNavigate?.(hit.nav)
                    setSearchOpen(false)
                    setSearchVal('')
                  }}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    border: 'none',
                    borderBottom: i < searchHits.length - 1 ? '1px solid var(--border)' : 'none',
                    background: 'transparent',
                    textAlign: 'left',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    fontFamily: 'inherit',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--foreground)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {hit.label}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted-foreground)' }} className="tabular-nums">{hit.sub}</div>
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent)', background: 'var(--accent-soft)', border: '1px solid var(--accent-border)', padding: '2px 8px', borderRadius: 10, flexShrink: 0 }}>
                    {hit.tag}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Fiscal Year */}
      <div
        title="Current Financial Year"
        style={{
          height: 36,
          padding: '0 12px',
          background: 'var(--surface-subtle)',
          borderRadius: 6,
          border: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          fontSize: 12.5,
          color: 'var(--secondary-foreground)',
          fontWeight: 500,
          flexShrink: 0,
        }}
      >
        <IconCalendar size={14} style={{ color: 'var(--muted-foreground)' }} />
        <span className="tabular-nums">{currentIndianFY()}</span>
      </div>

      {/* Notifications */}
      <button
        type="button"
        aria-label="Notifications"
        className="ui-btn ui-btn-outline"
        title={
          alertCount > 0
            ? `${lowStockCount} low stock items, ${pendingInvoiceCount} unpaid invoices`
            : 'No pending notifications'
        }
        onClick={() => {
          if (alertCount === 0) {
            onAction('No pending notifications', 'info')
            return
          }
          onAction(
            `${lowStockCount} low stock item${lowStockCount === 1 ? '' : 's'} · ${pendingInvoiceCount} unpaid invoice${pendingInvoiceCount === 1 ? '' : 's'}`,
            'warning'
          )
          if (lowStockCount > 0) onNavigate?.('inventory')
          else onNavigate?.('billing')
        }}
        style={{ width: 36, padding: 0, position: 'relative', flexShrink: 0 }}
      >
        <IconBell size={16} />
        {alertCount > 0 && (
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: 6,
              right: 6,
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: 'var(--accent)',
              border: '1.5px solid #FFFFFF',
            }}
          />
        )}
      </button>

      {/* Primary CTA */}
      <button
        type="button"
        className="ui-btn ui-btn-primary"
        onClick={() => (onQuickAction ? onQuickAction('new-invoice') : onAction('New Invoice created', 'success'))}
        style={{ flexShrink: 0 }}
      >
        <IconPlus size={15} />
        <span>New Invoice</span>
      </button>
    </header>
  )
}
