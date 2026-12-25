import { useCallback, useEffect, useState } from 'react';
import { exportExcel } from '../../persistence/database';
import { localDateISO } from '../../shared/validation';
import type { CustomDateBounds, ReportRange } from '../../services/reportService';
import DailySales from './DailySales';
import SalesByCustomer from './SalesByCustomer';
import ReceivablesAgeing from './ReceivablesAgeing';
import GSTSummary from './GSTSummary';
import ExtraReportsView, { EXTRA_REPORT_IDS, type ReportExportPayload } from './ExtraReportsView';

interface ReportsPageProps {
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

export type ReportId =
  | 'daily-sales' | 'sales-by-item' | 'sales-by-customer' | 'monthly-sales-trend'
  | 'purchase-summary' | 'purchase-by-supplier' | 'purchase-by-item'
  | 'profit-loss' | 'balance-sheet' | 'cash-flow'
  | 'gstr1' | 'gstr3b' | 'gst-input-output'
  | 'stock-summary' | 'low-stock' | 'stock-movement' | 'item-profitability'
  | 'receivables-ageing' | 'payables-ageing' | 'customer-statement';

interface Report {
  id: ReportId;
  label: string;
  desc: string;
}

interface Category {
  label: string;
  icon: string;
  reports: Report[];
}

const categories: Category[] = [
  {
    label: 'Sales Reports',
    icon: '',
    reports: [
      { id: 'daily-sales',         label: 'Daily Sales Summary',    desc: 'Day-wise sales, discounts & GST collected' },
      { id: 'sales-by-item',       label: 'Sales by Item',          desc: 'Product-wise revenue breakdown' },
      { id: 'sales-by-customer',   label: 'Sales by Customer',      desc: 'Customer-wise revenue analysis' },
      { id: 'monthly-sales-trend', label: 'Monthly Sales Trend',    desc: 'Month-over-month comparison' },
    ],
  },
  {
    label: 'Purchase Reports',
    icon: '',
    reports: [
      { id: 'purchase-summary',     label: 'Purchase Summary',      desc: 'Total purchases for selected period' },
      { id: 'purchase-by-supplier', label: 'Purchase by Supplier',  desc: 'Supplier-wise purchase analysis' },
      { id: 'purchase-by-item',     label: 'Purchase by Item',      desc: 'Item-wise purchase details' },
    ],
  },
  {
    label: 'Financial',
    icon: '',
    reports: [
      { id: 'profit-loss',   label: 'Profit & Loss',       desc: 'Income vs expenses summary' },
      { id: 'balance-sheet', label: 'Balance Sheet',       desc: 'Assets, liabilities & equity' },
      { id: 'cash-flow',     label: 'Cash Flow Statement', desc: 'Cash & bank inflows and outflows' },
    ],
  },
  {
    label: 'GST Reports',
    icon: '',
    reports: [
      { id: 'gstr1',            label: 'GSTR-1 (Sales)',       desc: 'Outward supplies invoice details' },
      { id: 'gstr3b',           label: 'GSTR-3B Summary',      desc: 'Monthly summary return' },
      { id: 'gst-input-output', label: 'GST Input vs Output',  desc: 'ITC vs output tax comparison' },
    ],
  },
  {
    label: 'Inventory',
    icon: '',
    reports: [
      { id: 'stock-summary',      label: 'Stock Summary',           desc: 'Current stock levels & valuation' },
      { id: 'low-stock',          label: 'Low Stock Report',        desc: 'Items at or below reorder level' },
      { id: 'stock-movement',     label: 'Stock Movement',          desc: 'Inward & outward stock movement' },
      { id: 'item-profitability', label: 'Item-wise Profitability', desc: 'Margin & profitability per item' },
    ],
  },
  {
    label: 'Outstanding',
    icon: '',
    reports: [
      { id: 'receivables-ageing', label: 'Receivables Ageing',  desc: 'Customer-wise ageing of dues' },
      { id: 'payables-ageing',    label: 'Payables Ageing',     desc: 'Supplier-wise ageing of payables' },
      { id: 'customer-statement', label: 'Customer Statement',  desc: 'Full ledger statement for a customer' },
    ],
  },
];

function getReportInfo(id: ReportId): Report | null {
  for (const cat of categories) {
    const r = cat.reports.find(r => r.id === id);
    if (r) return r;
  }
  return null;
}

function getMonthLabels() {
  const now = new Date();
  const thisMonth = now.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonth = prev.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  return { thisMonth, lastMonth };
}

export default function ReportsPage({ onAction }: ReportsPageProps) {
  const [activeReport, setActiveReport] = useState<ReportId>('daily-sales');
  const [dateRange, setDateRange] = useState<ReportRange>('this-month');
  const [customFrom, setCustomFrom] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return localDateISO(d);
  });
  const [customTo, setCustomTo] = useState(() => localDateISO());
  const [hoveredReport, setHoveredReport] = useState<ReportId | null>(null);
  const [hoveredPrint, setHoveredPrint] = useState(false);
  const [hoveredExport, setHoveredExport] = useState(false);
  const [exportPayload, setExportPayload] = useState<ReportExportPayload | null>(null);

  const info = getReportInfo(activeReport);
  const { thisMonth, lastMonth } = getMonthLabels();
  const customValid = !customFrom || !customTo || customFrom <= customTo;
  const customBounds: CustomDateBounds | undefined =
    dateRange === 'custom' && customValid ? { from: customFrom, to: customTo } : undefined;

  const periodLabel =
    dateRange === 'this-month'
      ? thisMonth
      : dateRange === 'last-month'
        ? lastMonth
        : `${customFrom || 'Start'} to ${customTo || 'Today'}`;

  useEffect(() => {
    setExportPayload(null);
  }, [activeReport]);

  const handleDataReady = useCallback((payload: ReportExportPayload) => {
    setExportPayload(payload);
  }, []);

  const handleExport = async () => {
    const reportTitle = info?.label ?? 'Business Report';
    if (!customValid && dateRange === 'custom') {
      onAction('Start date cannot be after end date.', 'error');
      return;
    }
    try {
      const payload = exportPayload ?? {
        headers: ['Report', 'Period', 'Note'],
        rows: [[reportTitle, periodLabel, 'No rows available for export']],
      };
      const filename = `${reportTitle.replace(/[^a-zA-Z0-9]/g, '-')}-${periodLabel.replace(/[^a-zA-Z0-9-]/g, '')}.xlsx`;
      const res = await exportExcel({
        defaultFilename: filename,
        sheetName: reportTitle.slice(0, 31),
        headers: payload.headers,
        rows: payload.rows,
      });
      if (!res.canceled && res.path) {
        onAction(`${reportTitle} exported to Excel: ${res.path}`, 'success');
      }
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Failed to export report.', 'error');
    }
  };

  function renderReport() {
    if (dateRange === 'custom' && !customValid) {
      return (
        <div style={{ background: '#F1F5F9', border: '1px solid #CBD5E1', borderRadius: 10, padding: 24, color: '#0F2A44', fontSize: 13 }}>
          Invalid custom date range: "From" date must be on or before "To" date.
        </div>
      );
    }
    if (activeReport === 'daily-sales') {
      return <DailySales dateRange={dateRange} customBounds={customBounds} periodLabel={periodLabel} onAction={onAction} onDataReady={handleDataReady} />;
    }
    if (activeReport === 'sales-by-customer') {
      return <SalesByCustomer dateRange={dateRange} customBounds={customBounds} periodLabel={periodLabel} onAction={onAction} onDataReady={handleDataReady} />;
    }
    if (activeReport === 'receivables-ageing') {
      return <ReceivablesAgeing dateRange={dateRange} customBounds={customBounds} periodLabel={periodLabel} onAction={onAction} onDataReady={handleDataReady} />;
    }
    if (activeReport === 'gstr3b') {
      return <GSTSummary dateRange={dateRange} customBounds={customBounds} periodLabel={periodLabel} onAction={onAction} onDataReady={handleDataReady} />;
    }
    if (EXTRA_REPORT_IDS.includes(activeReport)) {
      return (
        <ExtraReportsView
          reportId={activeReport}
          dateRange={dateRange}
          customBounds={customBounds}
          periodLabel={periodLabel}
          onAction={onAction}
          onDataReady={handleDataReady}
        />
      );
    }
    return null;
  }

  return (
    <div style={{ display: 'flex', height: '100%', overflow: 'hidden', fontFamily: 'inherit' }}>
      {/* Left Panel */}
      <div style={{ width: 240, minWidth: 240, background: '#FFFFFF', borderRight: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ padding: '16px', borderBottom: '1px solid #E2E8F0' }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#0F172A' }}>Reports</div>
          <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>All {categories.reduce((s, c) => s + c.reports.length, 0)} live reports</div>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
          {categories.map((cat) => (
            <div key={cat.label}>
              <div style={{ padding: '10px 16px 4px', fontSize: 11, fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>{cat.icon}</span>
                <span>{cat.label}</span>
              </div>
              {cat.reports.map((r) => {
                const isActive = activeReport === r.id;
                const isHovered = hoveredReport === r.id;
                return (
                  <div
                    key={r.id}
                    onClick={() => setActiveReport(r.id)}
                    onMouseEnter={() => setHoveredReport(r.id)}
                    onMouseLeave={() => setHoveredReport(null)}
                    style={{
                      padding: '8px 16px 8px 28px',
                      cursor: 'pointer',
                      background: isActive ? '#EEF4FB' : isHovered ? '#F6F8FA' : 'transparent',
                      borderLeft: isActive ? '3px solid #1D5FA7' : '3px solid transparent',
                      transition: 'all 0.12s',
                    }}
                  >
                    <div style={{ fontSize: 13, color: isActive ? '#0F2A44' : '#334155', fontWeight: isActive ? 600 : 400 }}>
                      {r.label}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Right Panel */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: '#F6F8FA' }}>
        {/* Report Header */}
        <div style={{ background: '#FFFFFF', borderBottom: '1px solid #E2E8F0', padding: '12px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#0F172A' }}>{info?.label}</div>
            <div style={{ fontSize: 12, color: '#64748B', marginTop: 1 }}>{info?.desc} · {periodLabel}</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', border: '1px solid #E2E8F0', borderRadius: 8, overflow: 'hidden', fontSize: 13 }}>
              {(['this-month', 'last-month', 'custom'] as ReportRange[]).map((r) => (
                <button
                  key={r}
                  onClick={() => setDateRange(r)}
                  style={{
                    padding: '6px 14px',
                    border: 'none',
                    background: dateRange === r ? '#0F2A44' : '#FFFFFF',
                    color: dateRange === r ? '#FFFFFF' : '#64748B',
                    fontWeight: dateRange === r ? 600 : 400,
                    cursor: 'pointer',
                    fontSize: 12,
                    borderRight: r !== 'custom' ? '1px solid #E2E8F0' : 'none',
                  }}
                >
                  {r === 'this-month' ? thisMonth : r === 'last-month' ? lastMonth : 'Custom'}
                </button>
              ))}
            </div>
            {dateRange === 'custom' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="date"
                  aria-label="From date"
                  value={customFrom}
                  onChange={e => setCustomFrom(e.target.value)}
                  style={{ height: 32, padding: '0 8px', border: '1px solid #E2E8F0', borderRadius: 6, fontSize: 12 }}
                />
                <span style={{ fontSize: 12, color: '#64748B' }}>to</span>
                <input
                  type="date"
                  aria-label="To date"
                  value={customTo}
                  onChange={e => setCustomTo(e.target.value)}
                  style={{ height: 32, padding: '0 8px', border: '1px solid #E2E8F0', borderRadius: 6, fontSize: 12 }}
                />
              </div>
            )}
            <button
              onClick={() => window.print()}
              onMouseEnter={() => setHoveredPrint(true)}
              onMouseLeave={() => setHoveredPrint(false)}
              style={{ padding: '7px 14px', border: '1px solid #E2E8F0', borderRadius: 7, background: hoveredPrint ? '#F6F8FA' : '#FFFFFF', color: '#334155', fontSize: 13, fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
            >
              Print
            </button>
            <button
              onClick={handleExport}
              onMouseEnter={() => setHoveredExport(true)}
              onMouseLeave={() => setHoveredExport(false)}
              style={{ padding: '7px 16px', border: 'none', borderRadius: 7, background: hoveredExport ? '#0A1E31' : '#0F2A44', color: '#FFFFFF', fontSize: 13, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
            >
              Export
            </button>
          </div>
        </div>

        {/* Report Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>
          {renderReport()}
        </div>
      </div>
    </div>
  );
}
