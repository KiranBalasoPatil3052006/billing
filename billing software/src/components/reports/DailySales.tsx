import { useEffect, useState } from 'react';
import { reportService, type CustomDateBounds, type ReportRange } from '../../services/reportService';
import type { ReportExportPayload } from './ExtraReportsView';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

interface DailySalesProps {
  dateRange: ReportRange;
  customBounds?: CustomDateBounds;
  periodLabel: string;
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  onDataReady?: (payload: ReportExportPayload) => void;
}

interface DailyRow {
  date: string
  day: string
  transactions: number
  gross: number
  returns: number
  discounts: number
  net: number
  gst: number
}

function fmt(n: number) {
  return '₹' + n.toLocaleString('en-IN');
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 8, padding: '10px 14px', fontSize: 13 }}>
        <div style={{ fontWeight: 600, marginBottom: 4, color: '#0F172A' }}>{label}</div>
        <div style={{ color: '#0F2A44' }}>Net Sales: {fmt(payload[0].value)}</div>
      </div>
    );
  }
  return null;
};

export default function DailySales({ dateRange, customBounds, periodLabel, onAction, onDataReady }: DailySalesProps) {
  const [hoveredRow, setHoveredRow] = useState<number | null>(null);
  const [rows, setRows] = useState<DailyRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    reportService.getSales(dateRange, customBounds)
      .then(result => {
        if (cancelled) return;
        setRows(result.daily);
        onDataReady?.({
          headers: ['Date', 'Day', 'Transactions', 'Gross Sales (₹)', 'Returns (₹)', 'Discounts (₹)', 'Net Sales (₹)', 'GST Collected (₹)'],
          rows: result.daily.map(r => [r.date, r.day, r.transactions, r.gross, r.returns, r.discounts, r.net, r.gst]),
        });
      })
      .catch(err => {
        if (!cancelled) onAction(err instanceof Error ? err.message : 'Failed to load daily sales.', 'error');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [dateRange, customBounds?.from, customBounds?.to, onAction, onDataReady]);

  const totalSales = rows.reduce((s, d) => s + d.net, 0);
  const totalTx = rows.reduce((s, d) => s + d.transactions, 0);
  const avgTx = totalTx > 0 ? Math.round(totalSales / totalTx) : 0;
  const maxNet = rows.length > 0 ? Math.max(...rows.map(item => item.net)) : 0;
  const topDay = rows.length > 0 ? rows.reduce((a, b) => (a.net > b.net ? a : b), rows[0]) : { date: '—', net: 0 };

  const kpis = [
    { label: 'Total Net Sales', value: fmt(totalSales), color: '#0F2A44' },
    { label: 'Total Transactions', value: totalTx.toString(), color: '#1D5FA7' },
    { label: 'Avg Transaction Value', value: fmt(avgTx), color: '#0F2A44' },
    { label: 'Top Selling Day', value: topDay.date, color: '#1D5FA7' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
        {kpis.map((k, i) => (
          <div key={i} style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '16px 18px' }}>
            <div style={{ fontSize: 12, color: '#64748B', marginBottom: 6, fontWeight: 500 }}>{k.label}</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: k.color }}>{k.value}</div>
          </div>
        ))}
      </div>

      {/* Area Chart */}
      <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '16px 18px' }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: '#0F172A', marginBottom: 12 }}>Daily Sales Trend — {periodLabel}</div>
        {loading ? (
          <div style={{ height: 180, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748B', fontSize: 13 }}>Loading sales…</div>
        ) : rows.length === 0 ? (
          <div style={{ height: 180, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748B', fontSize: 13 }}>No sales recorded for {periodLabel}.</div>
        ) : (
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={rows} margin={{ top: 5, right: 10, left: 10, bottom: 0 }}>
              <defs>
                <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#1D5FA7" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#1D5FA7" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => '₹' + (v / 1000) + 'k'} />
              <Tooltip content={<CustomTooltip />} />
              <Area type="monotone" dataKey="net" stroke="#1D5FA7" strokeWidth={2} fill="url(#salesGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Table */}
      <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ background: '#F6F8FA' }}>
              {['Date', 'Day', 'Transactions', 'Gross Sales', 'Returns', 'Discounts', 'Net Sales', 'GST Collected'].map((h) => (
                <th key={h} style={{ padding: '10px 12px', textAlign: h === 'Date' || h === 'Day' ? 'left' : 'right', fontWeight: 600, fontSize: 12, color: '#64748B', borderBottom: '1px solid #E2E8F0' }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ padding: 32, textAlign: 'center', color: '#64748B' }}>
                  {loading ? 'Loading…' : 'No invoices found in this period.'}
                </td>
              </tr>
            ) : rows.map((row, i) => {
              const isTop = maxNet > 0 && row.net === maxNet;
              const isHovered = hoveredRow === i;
              const bg = isTop ? '#F1F5F9' : isHovered ? '#F6F8FA' : '#FFFFFF';
              return (
                <tr
                  key={i}
                  style={{ background: bg, cursor: 'default', transition: 'background 0.15s' }}
                  onMouseEnter={() => setHoveredRow(i)}
                  onMouseLeave={() => setHoveredRow(null)}
                >
                  <td style={{ padding: '9px 12px', color: '#0F172A', fontWeight: isTop ? 600 : 400, borderBottom: '1px solid #F1F5F9' }}>{row.date}</td>
                  <td style={{ padding: '9px 12px', color: '#64748B', borderBottom: '1px solid #F1F5F9' }}>{row.day}</td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', color: '#0F172A', borderBottom: '1px solid #F1F5F9' }}>{row.transactions}</td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', color: '#0F172A', borderBottom: '1px solid #F1F5F9' }}>{fmt(row.gross)}</td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', color: '#0F2A44', borderBottom: '1px solid #F1F5F9' }}>{row.returns > 0 ? fmt(row.returns) : '—'}</td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', color: '#1D5FA7', borderBottom: '1px solid #F1F5F9' }}>{row.discounts > 0 ? fmt(row.discounts) : '—'}</td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', fontWeight: 600, color: isTop ? '#0F2A44' : '#0F2A44', borderBottom: '1px solid #F1F5F9' }}>{fmt(row.net)}</td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', color: '#64748B', borderBottom: '1px solid #F1F5F9' }}>{fmt(row.gst)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr style={{ background: '#F6F8FA' }}>
              <td colSpan={2} style={{ padding: '10px 12px', fontWeight: 700, color: '#0F172A', fontSize: 13 }}>Total</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#0F172A' }}>{totalTx}</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#0F172A' }}>{fmt(rows.reduce((s, d) => s + d.gross, 0))}</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#0F2A44' }}>{fmt(rows.reduce((s, d) => s + d.returns, 0))}</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#1D5FA7' }}>{fmt(rows.reduce((s, d) => s + d.discounts, 0))}</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#0F2A44' }}>{fmt(totalSales)}</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#64748B' }}>{fmt(rows.reduce((s, d) => s + d.gst, 0))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
