import { useEffect, useState } from 'react'
import {
  exportCsv,
  exportExcel,
  exportPdf,
  exportBusinessData,
  selectBusinessDataImport,
  executeBusinessDataImport,
  getSystemInfo,
  type BusinessDataExportResult,
  type BusinessDataImportPreview,
  type SystemInfo,
} from '../../persistence/database'
import { customerService } from '../../services/customerService'
import { supplierService } from '../../services/supplierService'
import { inventoryService } from '../../services/inventoryService'
import { billingService } from '../../services/billingService'
import { accountingService } from '../../services/accountingService'
import {
  card,
  modalBoxStyle,
  modalOverlayStyle,
  primaryBtn,
  secondaryBtn,
  sectionTitle,
  type SettingsTabProps,
} from './settingsStyles'

export default function DataManagementTab({ onAction }: SettingsTabProps) {
  const [sysInfo, setSysInfo] = useState<SystemInfo | null>(null)
  const [lastBackupPath, setLastBackupPath] = useState<string>('')
  const [backingUp, setBackingUp] = useState(false)
  const [restoring, setRestoring] = useState(false)

  const [exportingData, setExportingData] = useState(false)
  const [importingData, setImportingData] = useState(false)
  const [exportResultModal, setExportResultModal] = useState<BusinessDataExportResult | null>(null)
  const [importPreview, setImportPreview] = useState<BusinessDataImportPreview | null>(null)

  const [showUninstallModal, setShowUninstallModal] = useState(false)
  const [uninstallReadyMsg, setUninstallReadyMsg] = useState(false)

  useEffect(() => {
    getSystemInfo().then(setSysInfo).catch(() => {})
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (exportResultModal) setExportResultModal(null)
      else if (importPreview && !importingData) setImportPreview(null)
      else if (showUninstallModal && !exportingData) setShowUninstallModal(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [exportResultModal, importPreview, importingData, showUninstallModal, exportingData])

  const handleExportBusinessData = async () => {
    setExportingData(true)
    try {
      const res = await exportBusinessData()
      if (!res.canceled && res.path) {
        onAction('Business data exported successfully.', 'success')
        setExportResultModal(res)
      }
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Business data export failed.', 'error')
    } finally {
      setExportingData(false)
    }
  }

  const handleSelectBusinessDataImport = async () => {
    try {
      const preview = await selectBusinessDataImport()
      if (!preview.canceled && preview.filePath && preview.manifest) {
        setImportPreview(preview)
      }
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Import validation failed.', 'error')
    }
  }

  const handleExecuteImport = async () => {
    if (!importPreview?.filePath) return
    setImportingData(true)
    try {
      const res = await executeBusinessDataImport(importPreview.filePath)
      if (res.success) {
        onAction('Business data imported successfully. Reloading workspace…', 'success')
        setImportPreview(null)
        window.setTimeout(() => window.location.reload(), 600)
      }
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Business data import failed.', 'error')
    } finally {
      setImportingData(false)
    }
  }

  const handleUninstallExport = async () => {
    setExportingData(true)
    try {
      const res = await exportBusinessData()
      if (!res.canceled && res.path) {
        setUninstallReadyMsg(true)
        onAction('Your business data export is ready. You can now uninstall the application safely.', 'success')
      }
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Uninstall export failed.', 'error')
    } finally {
      setExportingData(false)
    }
  }

  const handleBackup = async () => {
    const desktop = window.patoraDesktop?.sqlite
    if (!desktop?.backup) {
      onAction('Database backup is supported in the desktop application runtime.', 'warning')
      return
    }
    setBackingUp(true)
    try {
      const res = await desktop.backup()
      if (!res.canceled && res.path) {
        setLastBackupPath(res.path)
        onAction(`Database backup created: ${res.path} (${((res.sizeBytes || 0) / 1024).toFixed(1)} KB)`, 'success')
      }
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Database backup failed.', 'error')
    } finally {
      setBackingUp(false)
    }
  }

  const handleRestore = async () => {
    const desktop = window.patoraDesktop?.sqlite
    if (!desktop?.restore) {
      onAction('Database restore is supported in the desktop application runtime.', 'warning')
      return
    }
    setRestoring(true)
    try {
      const res = await desktop.restore()
      if (!res.canceled && res.restored) {
        onAction('Database restored successfully. Safety backup created; app will relaunch.', 'success')
      }
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Database restore failed.', 'error')
    } finally {
      setRestoring(false)
    }
  }

  const handleExportAllCsv = async () => {
    try {
      const [customers, suppliers, items] = await Promise.all([
        customerService.listCustomers(),
        supplierService.listSuppliers(),
        inventoryService.listProducts(),
      ])
      const rows = [
        ...customers.map(c => ['Customer', c.id, c.name, c.phone, c.status, c.lastTransaction || '']),
        ...suppliers.map(s => ['Supplier', s.id, s.name, s.phone, s.status, s.lastTransaction || '']),
        ...items.map(i => ['Inventory', i.id, i.name, i.sku, i.status, `Stock: ${i.stock}`]),
      ]
      const res = await exportCsv({
        defaultFilename: 'Murali-Traders-Business-Data.csv',
        headers: ['Module', 'ID', 'Name', 'Contact / SKU', 'Status', 'Info'],
        rows,
      })
      if (!res.canceled && res.path) onAction(`Exported ${rows.length} records to CSV: ${res.path}`, 'success')
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'CSV export failed.', 'error')
    }
  }

  const handleExportInvoicesPdf = async () => {
    try {
      const invoices = await billingService.listInvoices()
      const res = await exportPdf({
        defaultFilename: 'Murali-Traders-Invoices-Summary.pdf',
        title: 'Murali Traders — Invoices Summary Report',
        headers: ['Invoice ID', 'Customer', 'Date', 'Total (₹)', 'Balance (₹)', 'Status'],
        rows: invoices.map(inv => [inv.id, inv.customer, inv.date, inv.total.toFixed(2), inv.balance.toFixed(2), inv.status]),
      })
      if (!res.canceled && res.path) onAction(`Exported ${invoices.length} invoices to PDF: ${res.path}`, 'success')
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'PDF export failed.', 'error')
    }
  }

  const handleExportAccountsExcel = async () => {
    try {
      const accounts = accountingService.listAccounts()
      const res = await exportExcel({
        defaultFilename: 'Murali-Traders-Accounts-Summary.xlsx',
        sheetName: 'Chart of Accounts',
        headers: ['Account Code', 'Account Name', 'Type', 'Debit (₹)', 'Credit (₹)', 'Balance (₹)'],
        rows: accounts.map(a => [a.code, a.name, a.type, a.debit, a.credit, a.balance]),
      })
      if (!res.canceled && res.path) onAction(`Exported ${accounts.length} accounts to Excel: ${res.path}`, 'success')
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Excel export failed.', 'error')
    }
  }

  return (
    <div>
      <div style={sectionTitle}>Data Management</div>

      <div style={{ ...card, border: '1px solid #BDD4EE', background: '#F6F8FA' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#0F2A44' }}>
              Business Data Portability (.mtdata)
            </div>
            <div style={{ fontSize: 13, color: '#475569', marginTop: 4 }}>
              Safely move or back up your business records between computers or software reinstallations.
            </div>
          </div>
          <span style={{ fontSize: 11, fontWeight: 700, background: '#EEF4FB', color: '#0F2A44', padding: '3px 8px', borderRadius: 4 }}>
            PORTABLE ARCHIVE
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 16 }}>
          <button style={{ ...primaryBtn, background: '#0F2A44', padding: '9px 18px' }} disabled={exportingData} onClick={handleExportBusinessData}>
            {exportingData ? 'Exporting Data…' : 'Export Business Data'}
          </button>
          <button style={{ ...secondaryBtn, background: '#FFFFFF', padding: '9px 18px', borderColor: '#0F2A44', color: '#0F2A44' }} disabled={importingData} onClick={handleSelectBusinessDataImport}>
            Import Business Data
          </button>
          <button
            style={{ ...secondaryBtn, background: '#F1F5F9', padding: '9px 18px', color: '#334155' }}
            onClick={() => {
              setShowUninstallModal(true)
              setUninstallReadyMsg(false)
            }}
          >
            Prepare for Uninstall
          </button>
        </div>

        <div style={{ fontSize: 12, color: '#64748B', marginTop: 12, borderTop: '1px solid #E2E8F0', paddingTop: 10 }}>
          <strong>Difference:</strong> <code>.mtdata</code> is a checksum-verified portable archive of business records. <code>.sqlite</code> is a raw local database snapshot.
        </div>
      </div>

      <div style={card}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#0F172A', marginBottom: 6 }}>
          Local SQLite Backup & Restore
        </div>
        <div style={{ fontSize: 13, color: '#64748B', marginBottom: 14 }}>
          Create manual SQLite snapshots or restore from a previous backup (app relaunches automatically on restore).
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16, fontSize: 13, background: '#F6F8FA', border: '1px solid #E2E8F0', borderRadius: 6, padding: 12 }}>
          <div><strong>Database Size:</strong> {sysInfo?.database.sizeBytes ? `${(sysInfo.database.sizeBytes / 1024).toFixed(1)} KB` : 'Unavailable'}</div>
          <div><strong>Schema Version:</strong> {sysInfo?.database.migrationVersion ? `v${sysInfo.database.migrationVersion}` : 'Unavailable'}</div>
          <div style={{ gridColumn: '1 / -1', wordBreak: 'break-all' }}>
            <strong>Database Path:</strong> {sysInfo?.database.path ?? 'Desktop runtime only'}
          </div>
          {lastBackupPath && (
            <div style={{ gridColumn: '1 / -1', wordBreak: 'break-all', color: '#0F2A44' }}>
              <strong>Last Backup Created:</strong> {lastBackupPath}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 12 }}>
          <button style={{ ...primaryBtn, background: '#1D5FA7' }} disabled={backingUp} onClick={handleBackup}>
            {backingUp ? 'Creating Backup…' : 'Backup Now'}
          </button>
          <button style={{ ...secondaryBtn, borderColor: '#0F2A44', color: '#0F2A44' }} disabled={restoring} onClick={handleRestore}>
            {restoring ? 'Restoring…' : 'Restore Backup'}
          </button>
        </div>
      </div>

      <div style={card}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#0F172A', marginBottom: 14 }}>
          Export Live Reports & Summaries
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button style={{ ...secondaryBtn, textAlign: 'left' }} onClick={handleExportAllCsv}>
            Export Customers, Suppliers & Inventory (CSV)
          </button>
          <button style={{ ...secondaryBtn, textAlign: 'left' }} onClick={handleExportInvoicesPdf}>
            Export Invoices Summary (PDF)
          </button>
          <button style={{ ...secondaryBtn, textAlign: 'left' }} onClick={handleExportAccountsExcel}>
            Export Chart of Accounts (Excel)
          </button>
        </div>
      </div>

      {exportResultModal && (
        <div style={modalOverlayStyle} onClick={() => setExportResultModal(null)}>
          <div role="dialog" aria-modal="true" aria-label="Business Data Export Complete" style={modalBoxStyle} onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: 18, fontWeight: 700, color: '#0F172A', marginBottom: 12 }}>
              Business Data Export Complete
            </div>
            <div style={{ fontSize: 14, color: '#475569', marginBottom: 16 }}>
              Your business data has been safely exported to the selected location:
            </div>
            <div style={{ background: '#F6F8FA', border: '1px solid #E2E8F0', padding: 12, borderRadius: 6, fontSize: 13, wordBreak: 'break-all', fontFamily: 'monospace', marginBottom: 16 }}>
              {exportResultModal.path}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 13, color: '#334155', marginBottom: 16 }}>
              <div><strong>File Size:</strong> {((exportResultModal.sizeBytes || 0) / 1024).toFixed(1)} KB</div>
              <div><strong>Export Time:</strong> {exportResultModal.timestamp ? new Date(exportResultModal.timestamp).toLocaleString('en-IN') : 'Just now'}</div>
            </div>
            <div style={{ maxHeight: 150, overflowY: 'auto', border: '1px solid #E2E8F0', borderRadius: 6, padding: '8px 12px', fontSize: 12, background: '#FFFFFF', marginBottom: 20 }}>
              {Object.entries(exportResultModal.recordCounts || {}).map(([tbl, cnt]) => (
                <div key={tbl} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0', borderBottom: '1px solid #F1F5F9' }}>
                  <span style={{ textTransform: 'capitalize' }}>{tbl.replace('_', ' ')}:</span>
                  <strong style={{ color: '#0F2A44' }}>{cnt}</strong>
                </div>
              ))}
            </div>
            <button style={{ ...primaryBtn, width: '100%' }} onClick={() => setExportResultModal(null)}>
              Done
            </button>
          </div>
        </div>
      )}

      {importPreview && (
        <div style={modalOverlayStyle} onClick={() => { if (!importingData) setImportPreview(null) }}>
          <div role="dialog" aria-modal="true" aria-label="Import Business Data" style={modalBoxStyle} onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: 18, fontWeight: 700, color: '#0F2A44', marginBottom: 10 }}>
              Import Business Data (.mtdata)
            </div>
            <div style={{ fontSize: 13, color: '#475569', marginBottom: 14 }}>
              <strong>Selected File:</strong> <span style={{ fontFamily: 'monospace' }}>{importPreview.filePath}</span>
            </div>
            <div style={{ background: '#F1F5F9', border: '1px solid #CBD5E1', padding: 12, borderRadius: 6, fontSize: 13, color: '#0F2A44', marginBottom: 16 }}>
              <strong>WARNING:</strong> Importing this file will replace current business data. An automatic SQLite safety backup will be created first.
            </div>
            <div style={{ maxHeight: 160, overflowY: 'auto', border: '1px solid #E2E8F0', borderRadius: 6, padding: '8px 12px', fontSize: 12, background: '#FFFFFF', marginBottom: 20 }}>
              {Object.entries(importPreview.recordSummary || {}).map(([tbl, cnt]) => (
                <div key={tbl} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', borderBottom: '1px solid #F1F5F9' }}>
                  <span style={{ textTransform: 'capitalize' }}>{tbl.replace('_', ' ')}:</span>
                  <strong style={{ color: '#0F2A44' }}>{cnt}</strong>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 12 }}>
              <button style={{ ...secondaryBtn, flex: 1 }} disabled={importingData} onClick={() => setImportPreview(null)}>
                Cancel
              </button>
              <button style={{ ...primaryBtn, flex: 1.5, background: '#0F2A44' }} disabled={importingData} onClick={handleExecuteImport}>
                {importingData ? 'Importing Data…' : 'Create Safety Backup & Import'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showUninstallModal && (
        <div style={modalOverlayStyle} onClick={() => { if (!exportingData) setShowUninstallModal(false) }}>
          <div role="dialog" aria-modal="true" aria-label="Prepare for Uninstall" style={{ ...modalBoxStyle, maxWidth: 520 }} onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: 18, fontWeight: 700, color: '#0F172A', marginBottom: 10 }}>
              Prepare for Uninstall
            </div>
            <div style={{ fontSize: 14, color: '#475569', lineHeight: 1.5, marginBottom: 16 }}>
              Murali Traders stores all business data locally on your computer. Export a portable <code>.mtdata</code> archive before uninstalling or migrating machines.
            </div>
            {uninstallReadyMsg && (
              <div style={{ background: '#E8EDF2', border: '1px solid #CBD5E1', padding: 12, borderRadius: 6, fontSize: 13, color: '#0F2A44', fontWeight: 600, marginBottom: 16 }}>
                Your business data export is ready. You can now uninstall the application safely.
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button style={{ ...primaryBtn, background: '#0F2A44', padding: '10px' }} disabled={exportingData} onClick={handleUninstallExport}>
                {exportingData ? 'Exporting Data…' : 'Export Business Data Before Uninstall'}
              </button>
              <button style={{ ...secondaryBtn, padding: '10px' }} disabled={exportingData} onClick={() => setShowUninstallModal(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
