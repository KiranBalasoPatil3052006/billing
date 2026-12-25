import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import Sidebar from './components/Sidebar'
import TopNav from './components/TopNav'
import Dashboard from './components/Dashboard'
import ToastContainer from './components/ToastContainer'
import { AuthProvider, useAuth } from './auth/AuthContext'
import LoginScreen from './components/auth/LoginScreen'
import type { Permission } from './services/authTypes'
import LicenseAccessBanner from './components/licensing/LicenseAccessBanner'
import LimitedAccessModal from './components/licensing/LimitedAccessModal'
import { getLicenseAccessPolicy, type LicenseAccessPolicy } from './persistence/database'

// Route-level code splitting: load heavy modules only when opened
const BillingPage = lazy(() => import('./components/billing/BillingPage'))
const CustomersPage = lazy(() => import('./components/customers/CustomersPage'))
const InventoryPage = lazy(() => import('./components/inventory/InventoryPage'))
const AccountsPage = lazy(() => import('./components/accounts/AccountsPage'))
const PurchasesPage = lazy(() => import('./components/purchases/PurchasesPage'))
const SuppliersPage = lazy(() => import('./components/suppliers/SuppliersPage'))
const ReportsPage = lazy(() => import('./components/reports/ReportsPage'))
const EmployeesPage = lazy(() => import('./components/employees/EmployeesPage'))
const SettingsPage = lazy(() => import('./components/settings/SettingsPage'))
const QuickActionModals = lazy(() => import('./components/quickactions/QuickActionModals'))

export type NavItem =
  | 'dashboard' | 'billing' | 'inventory' | 'purchases'
  | 'customers' | 'suppliers' | 'accounts' | 'reports'
  | 'employees' | 'settings'

export type Toast = { id: number; message: string; type: 'success' | 'info' | 'warning' | 'error' }

const NAV_PERMISSIONS: Partial<Record<NavItem, Permission>> = {
  dashboard: 'dashboard.view',
  billing: 'billing.view',
  inventory: 'inventory.view',
  purchases: 'purchases.view',
  customers: 'customers.view',
  suppliers: 'suppliers.view',
  accounts: 'accounts.view',
  reports: 'reports.view',
  employees: 'employees.view',
  settings: 'settings.view',
}

function PageLoader() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 48, color: 'var(--muted-foreground)', fontSize: 13 }}>
      <span
        style={{
          width: 16,
          height: 16,
          borderRadius: '50%',
          border: '2px solid var(--border-strong)',
          borderTopColor: 'var(--accent)',
          marginRight: 10,
          display: 'inline-block',
          animation: 'spin 0.65s linear infinite',
        }}
      />
      Loading view…
    </div>
  )
}

function AuthenticatedApp() {
  const { session, logout, hasPermission } = useAuth()
  const [activeNav, setActiveNav] = useState<NavItem>('dashboard')
  const [toasts, setToasts] = useState<Toast[]>([])
  const [activeQuickAction, setActiveQuickAction] = useState<string | null>(null)
  const [showLimitedModal, setShowLimitedModal] = useState(false)
  const [licensePolicy, setLicensePolicy] = useState<LicenseAccessPolicy | null>(null)
  const [dataVersion, setDataVersion] = useState(0)
  const [licenseVersion, setLicenseVersion] = useState(0)

  const toastSeqRef = useRef(1)
  const toastTimersRef = useRef<number[]>([])

  useEffect(() => {
    return () => {
      for (const timer of toastTimersRef.current) window.clearTimeout(timer)
      toastTimersRef.current = []
    }
  }, [])

  const addToast = useCallback((message: string, type: Toast['type'] = 'success') => {
    const id = toastSeqRef.current++
    setToasts(prev => [...prev, { id, message, type }])
    const timer = window.setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id))
      toastTimersRef.current = toastTimersRef.current.filter(t => t !== timer)
    }, 3500)
    toastTimersRef.current.push(timer)
  }, [])

  const bumpData = useCallback(() => setDataVersion(v => v + 1), [])
  const bumpLicense = useCallback(() => setLicenseVersion(v => v + 1), [])

  const handleQuickAction = useCallback(async (action: string) => {
    try {
      const policy = await getLicenseAccessPolicy()
      setLicensePolicy(policy)
      const isReadOnlyAction = action === 'print-reports'
      if (policy.isLimitedAccess && !isReadOnlyAction) {
        setShowLimitedModal(true)
        return
      }
      setActiveQuickAction(action)
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Unable to check license status.', 'error')
    }
  }, [addToast])

  if (!session) return <LoginScreen onAction={addToast} />

  const navigate = (nav: NavItem) => {
    const permission = NAV_PERMISSIONS[nav]
    if (permission && !hasPermission(permission)) {
      addToast('You do not have permission to access this area.', 'error')
      return
    }
    setActiveNav(nav)
  }

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--background)' }}>
      <Sidebar
        activeNav={activeNav}
        onNavigate={navigate}
        onLogout={() => {
          logout()
          addToast('Logged out successfully.', 'info')
        }}
        onAction={addToast}
        onQuickAction={handleQuickAction}
      />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <TopNav
          activeNav={activeNav}
          dataVersion={dataVersion}
          onNavigate={navigate}
          onAction={addToast}
          onQuickAction={handleQuickAction}
        />
        <LicenseAccessBanner refreshKey={licenseVersion} onNavigateToSettings={() => navigate('settings')} />
        <main style={{ flex: 1, overflow: 'auto', padding: '24px' }}>
          <Suspense fallback={<PageLoader />}>
            {activeNav === 'dashboard' && (
              <Dashboard
                dataVersion={dataVersion}
                onNavigate={navigate}
                onAction={addToast}
                onQuickAction={handleQuickAction}
              />
            )}
            {activeNav === 'billing' && <BillingPage onAction={addToast} onDataChanged={bumpData} />}
            {activeNav === 'customers' && <CustomersPage onAction={addToast} onDataChanged={bumpData} />}
            {activeNav === 'inventory' && <InventoryPage onAction={addToast} onDataChanged={bumpData} />}
            {activeNav === 'accounts' && <AccountsPage onAction={addToast} onDataChanged={bumpData} />}
            {activeNav === 'purchases' && <PurchasesPage onAction={addToast} onDataChanged={bumpData} />}
            {activeNav === 'suppliers' && <SuppliersPage onAction={addToast} onDataChanged={bumpData} />}
            {activeNav === 'reports' && <ReportsPage onAction={addToast} />}
            {activeNav === 'employees' && <EmployeesPage onAction={addToast} onDataChanged={bumpData} />}
            {activeNav === 'settings' && (
              <SettingsPage onAction={addToast} onLicenseUpdated={bumpLicense} />
            )}
          </Suspense>
        </main>
      </div>

      {activeQuickAction && (
        <Suspense fallback={null}>
          <QuickActionModals
            activeAction={activeQuickAction}
            onClose={() => setActiveQuickAction(null)}
            onAction={addToast}
            onSaved={bumpData}
          />
        </Suspense>
      )}

      {showLimitedModal && (
        <LimitedAccessModal
          policy={licensePolicy}
          onClose={() => setShowLimitedModal(false)}
          onNavigateToSettings={() => {
            setShowLimitedModal(false)
            navigate('settings')
          }}
          onLicenseUpdated={bumpLicense}
          onAction={addToast}
        />
      )}

      <ToastContainer
        toasts={toasts}
        onDismiss={id => setToasts(prev => prev.filter(t => t.id !== id))}
      />
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AuthenticatedApp />
    </AuthProvider>
  )
}
