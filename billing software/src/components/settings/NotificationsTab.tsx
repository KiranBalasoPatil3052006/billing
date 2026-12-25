import { useState } from 'react'
import { settingsService, type NotificationSettings } from '../../services/settingsService'
import {
  card,
  primaryBtn,
  sectionTitle,
  Toggle,
  type SettingsTabProps,
} from './settingsStyles'

const NOTIF_ITEMS: Array<{ key: keyof NotificationSettings; label: string; desc: string }> = [
  { key: 'lowStockAlerts', label: 'Low Stock Alerts', desc: 'Show alerts in the top bar when items drop to or below reorder level' },
  { key: 'overdueInvoiceAlerts', label: 'Overdue Invoice Alerts', desc: 'Highlight unpaid invoices in notification alerts' },
  { key: 'paymentReceivedAlerts', label: 'Payment Received Alerts', desc: 'Notify when invoice payments are recorded' },
  { key: 'dailySummary', label: 'Daily Summary', desc: 'Include daily sales summary preference' },
  { key: 'backupReminders', label: 'Backup Reminders', desc: 'Remind to export regular local SQLite or .mtdata backups' },
]

export default function NotificationsTab({ onAction }: SettingsTabProps) {
  const [form, setForm] = useState<NotificationSettings>(() => settingsService.getNotifications())

  const handleSave = () => {
    try {
      const saved = settingsService.saveNotifications(form)
      setForm(saved)
      onAction('Notification preferences saved.', 'success')
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Failed to save notification preferences.', 'error')
    }
  }

  return (
    <div>
      <div style={sectionTitle}>Notifications</div>

      <div style={card}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#0F172A', marginBottom: 14 }}>Alert Preferences</div>
        {NOTIF_ITEMS.map(({ key, label, desc }, idx) => (
          <div
            key={key}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 16,
              paddingBottom: idx < NOTIF_ITEMS.length - 1 ? 14 : 0,
              marginBottom: idx < NOTIF_ITEMS.length - 1 ? 14 : 0,
              borderBottom: idx < NOTIF_ITEMS.length - 1 ? '1px solid #F1F5F9' : 'none',
            }}
          >
            <div>
              <div style={{ fontSize: 14, color: '#0F172A', fontWeight: 500 }}>{label}</div>
              <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>{desc}</div>
            </div>
            <Toggle label={label} value={form[key]} onChange={v => setForm(p => ({ ...p, [key]: v }))} />
          </div>
        ))}
      </div>

      <button style={primaryBtn} onClick={handleSave}>
        Save Preferences
      </button>
    </div>
  )
}
