import { useEffect, useState } from 'react';
import { reportService, type CustomDateBounds, type ReportRange } from '../../services/reportService';
import type { ReportExportPayload } from './ExtraReportsView';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';

interface SalesByCustomerProps {
  dateRange: ReportRange;
  customBounds?: CustomDateBounds;
  periodLabel: string;
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  onDataReady?: (payload: ReportExportPayload) => void;
}

function fmt(n: number) {
  return '₹' + n.toLocaleString('en-IN');
}

const COLORS = ['#0F2A44', '#1D5FA7', '#334155', '#64748B', '#0F2A44', '#1D5FA7', '#475569', '#94A3B8'];

const CustomTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    return (
      <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 8, padding: '10px 14px', fontSize: 13 }}>
        <div style={{ fontWeight: 600, color: '#0F172A', marginBottom: 4 }}>{payload[0].payload.shortName}</div>
        <div style={{ color: '#0F2A44' }}>Net Sales: {fmt(payload[0].value)}</div>
      </div>
    );
  }
  return null;
};

export default function SalesByCustomer({ dateRange, customBounds, periodLabel, onAction, onDataReady }: SalesByCustomerProps) {
  const [hoveredRow, setHoveredRow] = useState<number | null>(null);
  const [rows, setRows] = useState<Array<{ name: string; invoices: number; gross: number; discount: number; sales: number; paid: number; outstanding: number }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    reportService.getSalesByCustomer(dateRange, customBounds)
      .then(result => {
        if (cancelled) return;
        setRows(result.rows);
        const total = result.rows.reduce((sum, r) => sum + r.sales, 0);
        onDataReady?.({
          headers: ['Rank', 'Customer', 'Invoices', 'Gross Sales (₹)', 'Discount (₹)', 'Net Sales (₹)', 'Paid (₹)', 'Outstanding (₹)', '% of Total'],
          rows: result.rows.map((r, idx) => [
            idx + 1,
            r.name,
            r.invoices,
            r.gross,
            r.discount,
            r.sales,
            r.paid,
            r.outstanding,
            total > 0 ? Number(((r.sales / total) * 100).toFixed(1)) : 0,
          ]),
        });
      })
      .catch(err => {
        if (!cancelled) onAction(err instanceof Error ? err.message : 'Failed to load customer sales.', 'error');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [dateRange, customBounds?.from, customBounds?.to, onAction, onDataReady]);

  const totalSales = rows.reduce((sum, row) => sum + row.sales, 0);
  const customers = rows.map((row, index) => ({
    ...row,
    rank: index + 1,
    net: row.sales,
    pct: totalSales > 0 ? Number(((row.sales / totalSales) * 100).toFixed(1)) : 0,
  }));
  const maxPct = customers[0]?.pct ?? 0;
  const top5 = customers.slice(0, 5);
  const chartData = customers.slice(0, 8).map(c => ({
    shortName: c.name.length > 18 ? c.name.slice(0, 18) + '…' : c.name,
    net: c.net,
  }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Top 5 Cards */}
      <div>
        <div style={{ fontSize: 13, fontWeight: 600, color: '#64748B', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Top 5 Customers by Revenue — {periodLabel}
        </div>
        {top5.length === 0 ? (
          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: 28, textAlign: 'center', color: '#64748B', fontSize: 13 }}>
            {loading ? 'Loading customer sales…' : `No sales recorded for ${periodLabel}.`}
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12 }}>
            {top5.map((c, i) => (
              <div key={i} style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '14px 16px', position: 'relative', overflow: 'hidden' }}>
                <div style={{ position: 'absolute', top: 10, right: 12, fontSize: 22, fontWeight: 800, color: '#F1F5F9' }}>#{c.rank}</div>
                <div style={{ fontSize: 11, fontWeight: 600, color: '#64748B', marginBottom: 4 }}>#{c.rank}</div>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#0F172A', marginBottom: 8, lineHeight: 1.3 }}>{c.name}</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: '#0F2A44' }}>{fmt(c.net)}</div>
                <div style={{ fontSize: 11, color: '#64748B', marginTop: 4 }}>{c.invoices} invoices · {c.pct}% of total</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bar Chart */}
      <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '16px 18px' }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: '#0F172A', marginBottom: 12 }}>Top 8 Customers — Net Sales</div>
        {chartData.length === 0 ? (
          <div style={{ height: 220, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748B', fontSize: 13 }}>No data to display.</div>
        ) : (
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={chartData} layout="vertical" margin={{ top: 0, right: 20, left: 10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => '₹' + (v / 1000) + 'k'} />
              <YAxis type="category" dataKey="shortName" width={160} tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="net" radius={[0, 4, 4, 0]} barSize={22}>
                {chartData.map((_, idx) => (
                  <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Table */}
      <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ background: '#F6F8FA' }}>
              {['Rank', 'Customer', 'Invoices', 'Gross Sales', 'Discount', 'Net Sales', 'Outstanding', '% of Total'].map(h => (
                <th key={h} style={{ padding: '10px 12px', textAlign: h === 'Rank' || h === 'Customer' ? 'left' : 'right', fontWeight: 600, fontSize: 12, color: '#64748B', borderBottom: '1px solid #E2E8F0' }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {customers.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ padding: 32, textAlign: 'center', color: '#64748B' }}>
                  {loading ? 'Loading…' : 'No customer sales found.'}
                </td>
              </tr>
            ) : customers.map((row, i) => {
              const isHovered = hoveredRow === i;
              const barPct = maxPct > 0 ? Math.min(100, (row.pct / maxPct) * 100) : 0;
              return (
                <tr
                  key={i}
                  style={{ background: isHovered ? '#F6F8FA' : '#FFFFFF', transition: 'background 0.15s', cursor: 'default' }}
                  onMouseEnter={() => setHoveredRow(i)}
                  onMouseLeave={() => setHoveredRow(null)}
                >
                  <td style={{ padding: '9px 12px', borderBottom: '1px solid #F1F5F9' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, borderRadius: '50%', background: COLORS[i % COLORS.length], color: '#FFFFFF', fontSize: 11, fontWeight: 700 }}>
                      {row.rank}
                    </span>
                  </td>
                  <td style={{ padding: '9px 12px', color: '#0F172A', fontWeight: 500, borderBottom: '1px solid #F1F5F9' }}>{row.name}</td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', color: '#64748B', borderBottom: '1px solid #F1F5F9' }}>{row.invoices}</td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', color: '#0F172A', borderBottom: '1px solid #F1F5F9' }}>{fmt(row.gross)}</td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', color: '#1D5FA7', borderBottom: '1px solid #F1F5F9' }}>{fmt(row.discount)}</td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', fontWeight: 600, color: '#0F2A44', borderBottom: '1px solid #F1F5F9' }}>{fmt(row.net)}</td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', color: row.outstanding > 0 ? '#0F2A44' : '#1D5FA7', fontWeight: row.outstanding > 0 ? 500 : 400, borderBottom: '1px solid #F1F5F9' }}>
                    {row.outstanding > 0 ? fmt(row.outstanding) : 'Nil'}
                  </td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', borderBottom: '1px solid #F1F5F9' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
                      <div style={{ width: 60, height: 6, background: '#F1F5F9', borderRadius: 3, overflow: 'hidden' }}>
                        <div style={{ width: `${barPct}%`, height: '100%', background: COLORS[i % COLORS.length], borderRadius: 3 }} />
                      </div>
                      <span style={{ color: '#0F172A', minWidth: 40, textAlign: 'right' }}>{row.pct}%</span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr style={{ background: '#F6F8FA' }}>
              <td colSpan={2} style={{ padding: '10px 12px', fontWeight: 700, color: '#0F172A' }}>Total</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700 }}>{customers.reduce((s, c) => s + c.invoices, 0)}</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700 }}>{fmt(customers.reduce((s, c) => s + c.gross, 0))}</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700 }}>{fmt(customers.reduce((s, c) => s + c.discount, 0))}</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#0F2A44' }}>{fmt(totalSales)}</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#0F2A44' }}>{fmt(customers.reduce((s, c) => s + c.outstanding, 0))}</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700 }}>{totalSales > 0 ? '100%' : '0%'}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
