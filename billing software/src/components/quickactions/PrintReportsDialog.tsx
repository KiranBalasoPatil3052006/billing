import { useState } from 'react'
import { exportExcel, exportPdf } from '../../persistence/database'
import { accountingService } from '../../services/accountingService'
import { inventoryService } from '../../services/inventoryService'
import { purchaseService } from '../../services/purchaseService'
import { parseBusinessDate, reportService, windowForRange, type ReportRange } from '../../services/reportService'
import { roundMoney } from '../../domain/calculations'
import { localDateISO } from '../../shared/validation'
import { DialogShell } from './OverlayShells'
import { C, fieldWrap, ghostBtn, inputStyle, labelStyle, primaryBtn, type ActionCallback } from './quickActionStyles'

const REPORT_TYPES = [
  { id: 'sales', label: 'Sales Report', icon: '' },
  { id: 'purchase', label: 'Purchase Report', icon: '' },
  { id: 'pl', label: 'Profit & Loss', icon: '' },
  { id: 'stock', label: 'Stock Report', icon: '' },
  { id: 'gst', label: 'GST Report', icon: '' },
  { id: 'outstanding', label: 'Outstanding', icon: '' },
]

export default function PrintReportsDialog({
  onClose,
  onAction,
}: {
  onClose: () => void
  onAction: ActionCallback
}) {
  const [selectedReport, setSelectedReport] = useState<string | null>(null)
  const [dateRange, setDateRange] = useState<ReportRange>('this-month')
  const [format, setFormat] = useState<'PDF' | 'Excel'>('PDF')
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date()
    d.setDate(1)
    return localDateISO(d)
  })
  const [toDate, setToDate] = useState(() => localDateISO())
  const [exporting, setExporting] = useState(false)

  const handleExport = async () => {
    if (exporting) return
    if (!selectedReport) {
      onAction('Please select a report type.', 'warning')
      return
    }
    if (dateRange === 'custom' && (!fromDate || !toDate || fromDate > toDate)) {
      onAction('Select a valid custom date range (From date must be on or before To date).', 'warning')
      return
    }
    const custom = dateRange === 'custom' ? { from: fromDate, to: toDate } : undefined
    const label = REPORT_TYPES.find(r => r.id === selectedReport)?.label ?? selectedReport
    setExporting(true)
    try {
      let headers: string[] = []
      let rows: Array<Array<string | number>> = []

      if (selectedReport === 'sales') {
        const res = await reportService.getSales(dateRange, custom)
        headers = ['Date', 'Day', 'Transactions', 'Gross (₹)', 'Discounts (₹)', 'Net Sales (₹)', 'GST (₹)']
        rows = res.daily.map(d => [d.date, d.day, d.transactions, d.gross, d.discounts, d.net, d.gst])
      } else if (selectedReport === 'purchase') {
        const win = windowForRange(dateRange, custom)
        const pos = (await purchaseService.listPurchases()).filter(p => {
          const t = parseBusinessDate(p.date).getTime()
          return p.status !== 'cancelled' && p.lifecycle !== 'DRAFT' && t >= win.from.getTime() && t <= win.to.getTime()
        })
        headers = ['PO ID', 'Date', 'Supplier', 'Status', 'Total (₹)', 'Balance (₹)']
        rows = pos.map(p => [p.id, p.date, p.supplier, p.status, roundMoney(p.total), roundMoney(p.balance)])
      } else if (selectedReport === 'pl') {
        const accts = accountingService.listAccounts().filter(a => a.type === 'income' || a.type === 'expense')
        headers = ['Code', 'Account', 'Type', 'Debit (₹)', 'Credit (₹)', 'Balance (₹)']
        rows = accts.map(a => [a.code, a.name, a.type, a.debit, a.credit, a.balance])
      } else if (selectedReport === 'stock') {
        const items = await inventoryService.listProducts()
        headers = ['SKU', 'Item', 'Category', 'Stock', 'Unit', 'Purchase Rate (₹)', 'Stock Value (₹)']
        rows = items.map(i => [i.sku, i.name, i.category, i.stock, i.unit, i.purchaseRate, roundMoney(i.stock * i.purchaseRate)])
      } else if (selectedReport === 'gst') {
        const gst = await reportService.getGST(dateRange, custom)
        headers = ['Particulars', 'Taxable Value (₹)', 'Total GST (₹)']
        rows = [
          ['Outward Supplies (Output GST)', gst.taxableSales, gst.outputGST],
          ['Inward Supplies (Input Tax Credit)', gst.taxablePurchases, gst.inputGST],
          ['Net GST Payable', '', gst.netGSTPayable],
        ]
      } else if (selectedReport === 'outstanding') {
        const rec = await reportService.getReceivables(dateRange, custom)
        headers = ['Customer', 'Total (₹)', '0–30 days', '31–60 days', '61–90 days', '90+ days', 'Last Payment']
        rows = rec.rows.map(r => [r.name, r.total, r.b0_30, r.b31_60, r.b61_90, r.b90p, r.lastPayment])
      }

      if (format === 'Excel') {
        const res = await exportExcel({
          defaultFilename: `${label.replace(/[^a-zA-Z0-9]/g, '-')}-Report.xlsx`,
          sheetName: label,
          headers,
          rows,
        })
        if (!res.canceled && res.path) onAction(`${label} exported to Excel: ${res.path}`, 'success')
      } else {
        const res = await exportPdf({
          defaultFilename: `${label.replace(/[^a-zA-Z0-9]/g, '-')}-Report.pdf`,
          title: `${label} (${dateRange === 'custom' ? `${fromDate} to ${toDate}` : dateRange})`,
          headers,
          rows,
        })
        if (!res.canceled && res.path) onAction(`${label} exported to PDF: ${res.path}`, 'success')
      }
      onClose()
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Failed to export report.', 'error')
    } finally {
      setExporting(false)
    }
  }

  return (
    <DialogShell
      width={440}
      title="Export Live Reports"
      onClose={() => { if (!exporting) onClose() }}
      footer={
        <>
          <button style={{ ...primaryBtn, opacity: exporting ? 0.6 : 1 }} disabled={exporting} onClick={handleExport}>
            {exporting ? 'Exporting…' : `Export ${format}`}
          </button>
          <button style={ghostBtn} disabled={exporting} onClick={onClose}>
            Cancel
          </button>
        </>
      }
    >
      <div style={{ fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 10 }}>Report Type</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 20 }}>
        {REPORT_TYPES.map(r => (
          <button
            key={r.id}
            type="button"
            onClick={() => setSelectedReport(r.id)}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
              gap: 6,
              padding: '14px 14px',
              border: `2px solid ${selectedReport === r.id ? C.accent : C.border}`,
              borderRadius: 8,
              background: selectedReport === r.id ? '#EEF4FB' : '#FFFFFF',
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            <span style={{ fontSize: 22 }}>{r.icon}</span>
            <span style={{ fontSize: 13, fontWeight: selectedReport === r.id ? 600 : 400, color: selectedReport === r.id ? C.primary : '#334155' }}>
              {r.label}
            </span>
          </button>
        ))}
      </div>

      <div style={{ fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 10 }}>Date Range</div>
      <div style={{ display: 'flex', gap: 8, marginBottom: dateRange === 'custom' ? 12 : 20 }}>
        {([
          { id: 'this-month' as const, label: 'This Month' },
          { id: 'last-month' as const, label: 'Last Month' },
          { id: 'custom' as const, label: 'Custom' },
        ]).map(({ id, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => setDateRange(id)}
            style={{
              padding: '7px 14px',
              border: `1px solid ${dateRange === id ? C.accent : C.border}`,
              borderRadius: 6,
              background: dateRange === id ? '#EEF4FB' : '#FFFFFF',
              color: dateRange === id ? C.primary : '#334155',
              fontSize: 13,
              fontWeight: dateRange === id ? 600 : 400,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {dateRange === 'custom' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 12px', marginBottom: 20 }}>
          <div style={fieldWrap}>
            <label htmlFor="pr-from" style={labelStyle}>From</label>
            <input id="pr-from" type="date" style={inputStyle} value={fromDate} onChange={e => setFromDate(e.target.value)} />
          </div>
          <div style={fieldWrap}>
            <label htmlFor="pr-to" style={labelStyle}>To</label>
            <input id="pr-to" type="date" style={inputStyle} value={toDate} onChange={e => setToDate(e.target.value)} />
          </div>
        </div>
      )}

      <div style={{ fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 10 }}>Format</div>
      <div style={{ display: 'flex', border: `1px solid ${C.border}`, borderRadius: 8, overflow: 'hidden', marginBottom: 4 }}>
        {(['PDF', 'Excel'] as const).map(f => (
          <button
            key={f}
            type="button"
            onClick={() => setFormat(f)}
            style={{
              flex: 1,
              padding: '10px 0',
              border: 'none',
              background: format === f ? C.primary : '#FFFFFF',
              color: format === f ? '#FFFFFF' : '#334155',
              fontSize: 14,
              fontWeight: format === f ? 600 : 400,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            {f}
          </button>
        ))}
      </div>
    </DialogShell>
  )
}
