import React from 'react'
import { BrandMark, IconCheck } from '../ui/Icons'
import { getSystemInfo, type SystemInfo } from '../../persistence/database'
import { card, sectionTitle, type SettingsTabProps } from './settingsStyles'

const MODULES_LICENSED = [
  'Billing & Invoicing',
  'Inventory Management',
  'Accounts & Finance',
  'Purchase Management',
  'Customer Management',
  'GST Summary & Reports',
  'Employee Management',
  'Multi-user Access',
]

export default function AboutTab(_props: SettingsTabProps) {
  const [info, setInfo] = React.useState<SystemInfo | null>(null)

  React.useEffect(() => {
    getSystemInfo().then(res => setInfo(res)).catch(() => {})
  }, [])

  return (
    <div>
      <div style={sectionTitle}>About</div>

      <div style={{ ...card, textAlign: 'center' as const, padding: 32 }}>
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 12,
            background: 'var(--primary)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 14px',
          }}
        >
          <BrandMark size={28} />
        </div>
        <div style={{ fontSize: 21, fontWeight: 700, color: 'var(--primary)', marginBottom: 4 }}>Murali Traders</div>
        <div style={{ fontSize: 13, fontWeight: 600, color: '#475569', marginBottom: 4 }}>
          Pipes & Tubes Trading — Business Management System
        </div>
        <div style={{ fontSize: 12, color: '#64748B', marginBottom: 2 }}>
          Application Version {info?.app.version ? `v${info.app.version}` : 'Loading…'} — Desktop Edition
        </div>
      </div>

      <div style={card}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#0F172A', marginBottom: 14 }}>Included Modules</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {MODULES_LICENSED.map(m => (
            <div key={m} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--secondary-foreground)' }}>
              <IconCheck size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
              {m}
            </div>
          ))}
        </div>
      </div>

      <div style={card}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#0F172A', marginBottom: 14 }}>System Information</div>
        {[
          { label: 'Application Version', value: info?.app.version ? `v${info.app.version}` : 'N/A' },
          { label: 'Electron Runtime', value: info?.runtime.electron ? `v${info.runtime.electron}` : 'N/A' },
          { label: 'Chromium Engine', value: info?.runtime.chrome ? `v${info.runtime.chrome}` : 'N/A' },
          { label: 'Node.js', value: info?.runtime.node ? `v${info.runtime.node}` : 'N/A' },
          { label: 'Database Engine', value: info?.database.sqliteVersion ? `SQLite ${info.database.sqliteVersion}` : 'N/A' },
          { label: 'Database File Size', value: info?.database.sizeBytes ? `${(info.database.sizeBytes / 1024).toFixed(1)} KB` : 'N/A' },
          { label: 'Schema Migration Version', value: info?.database.migrationVersion ? `Version ${info.database.migrationVersion}` : 'N/A' },
          { label: 'OS & Architecture', value: info?.system.platform ? `${info.system.platform} (${info.system.arch})` : 'N/A' },
          { label: 'Application Data Location', value: info?.paths.userData ?? 'N/A' },
          { label: 'Database File Path', value: info?.database.path ?? 'N/A' },
        ].map(({ label, value }) => (
          <div
            key={label}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingBottom: 10,
              marginBottom: 10,
              borderBottom: '1px solid #F1F5F9',
            }}
          >
            <span style={{ fontSize: 13, color: '#64748B' }}>{label}</span>
            <span style={{ fontSize: 13, fontWeight: 500, color: '#0F172A', wordBreak: 'break-all', marginLeft: 16, textAlign: 'right' }}>
              {value}
            </span>
          </div>
        ))}
      </div>

      <div style={{ fontSize: 12.5, color: '#64748B' }}>
        For software updates or technical support, contact Murali Traders support and reference the application and schema versions above.
      </div>
    </div>
  )
}
