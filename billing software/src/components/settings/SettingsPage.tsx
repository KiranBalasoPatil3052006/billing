import { useState } from 'react'
import AboutTab from './AboutTab'
import CompanyProfileTab from './CompanyProfileTab'
import DataManagementTab from './DataManagementTab'
import InvoiceSettingsTab from './InvoiceSettingsTab'
import NotificationsTab from './NotificationsTab'
import PaymentMethodsTab from './PaymentMethodsTab'
import SoftwareLicenseTab from './SoftwareLicenseTab'
import TaxGstTab from './TaxGstTab'
import UsersPermissionsTab from './UsersPermissionsTab'
import type { SettingsTabProps } from './settingsStyles'

type Category =
  | 'company'
  | 'users'
  | 'invoice'
  | 'tax'
  | 'payment'
  | 'notifications'
  | 'data'
  | 'license'
  | 'about'

const NAV_ITEMS: { id: Category; label: string }[] = [
  { id: 'company', label: 'Company Profile' },
  { id: 'users', label: 'Users & Permissions' },
  { id: 'invoice', label: 'Invoice Settings' },
  { id: 'tax', label: 'Tax & GST' },
  { id: 'payment', label: 'Payment Methods' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'data', label: 'Data Management' },
  { id: 'license', label: 'Software License' },
  { id: 'about', label: 'About' },
]

export default function SettingsPage({ onAction, onLicenseUpdated }: SettingsTabProps) {
  const [active, setActive] = useState<Category>('company')

  const renderPanel = () => {
    switch (active) {
      case 'company':
        return <CompanyProfileTab onAction={onAction} />
      case 'users':
        return <UsersPermissionsTab onAction={onAction} />
      case 'invoice':
        return <InvoiceSettingsTab onAction={onAction} />
      case 'tax':
        return <TaxGstTab onAction={onAction} />
      case 'payment':
        return <PaymentMethodsTab onAction={onAction} />
      case 'notifications':
        return <NotificationsTab onAction={onAction} />
      case 'data':
        return <DataManagementTab onAction={onAction} />
      case 'license':
        return <SoftwareLicenseTab onAction={onAction} onLicenseUpdated={onLicenseUpdated} />
      case 'about':
        return <AboutTab onAction={onAction} />
    }
  }

  return (
    <div
      style={{
        display: 'flex',
        height: '100%',
        background: '#F6F8FA',
        fontFamily: 'inherit',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          width: 200,
          flexShrink: 0,
          background: '#FFFFFF',
          borderRight: '1px solid #E2E8F0',
          display: 'flex',
          flexDirection: 'column',
          paddingTop: 16,
        }}
      >
        <div
          style={{
            padding: '0 16px 12px',
            fontSize: 11,
            fontWeight: 600,
            color: '#64748B',
            letterSpacing: '0.08em',
            textTransform: 'uppercase' as const,
          }}
        >
          Settings
        </div>
        {NAV_ITEMS.map(item => (
          <button
            key={item.id}
            onClick={() => setActive(item.id)}
            style={{
              display: 'block',
              width: '100%',
              textAlign: 'left',
              padding: '10px 16px',
              border: 'none',
              background: active === item.id ? '#EEF4FB' : 'transparent',
              color: active === item.id ? '#0F2A44' : '#334155',
              fontSize: 13,
              fontWeight: active === item.id ? 600 : 400,
              cursor: 'pointer',
              borderLeft: active === item.id ? '3px solid #0F2A44' : '3px solid transparent',
              fontFamily: 'inherit',
              transition: 'background 0.1s',
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 28 }}>{renderPanel()}</div>
    </div>
  )
}
