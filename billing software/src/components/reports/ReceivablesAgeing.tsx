import { useEffect, useState } from 'react';
import { reportService, type CustomDateBounds, type ReportRange } from '../../services/reportService';
import type { ReportExportPayload } from './ExtraReportsView';

interface ReceivablesAgeingProps {
  dateRange: ReportRange;
  customBounds?: CustomDateBounds;
  periodLabel: string;
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  onDataReady?: (payload: ReportExportPayload) => void;
}

function fmt(n: number) {
  if (n === 0) return '—';
  return '₹' + n.toLocaleString('en-IN');
}

function fmtTotal(n: number) {
  return '₹' + n.toLocaleString('en-IN');
}

const buckets = [
  { key: 'b0_30',  label: 'Current (0–30 days)', color: '#0F2A44', bg: '#E8EDF2', light: '#F1F5F9' },
  { key: 'b31_60', label: '31–60 days',           color: '#1D5FA7', bg: '#EEF4FB', light: '#F6F8FA' },
  { key: 'b61_90', label: '61–90 days',           color: '#1D5FA7', bg: '#EEF4FB', light: '#F6F8FA' },
  { key: 'b90p',   label: '90+ days (Critical)',  color: '#0F2A44', bg: '#E8EDF2', light: '#F1F5F9' },
] as const;

type BucketKey = 'b0_30' | 'b31_60' | 'b61_90' | 'b90p';

export default function ReceivablesAgeing({ dateRange, customBounds, periodLabel, onAction, onDataReady }: ReceivablesAgeingProps) {
  const [hoveredRow, setHoveredRow] = useState<number | null>(null);
  const [liveCustomers, setLiveCustomers] = useState<Array<{ name: string; total: number; b0_30: number; b31_60: number; b61_90: number; b90p: number; lastPayment: string }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    reportService.getReceivables(dateRange, customBounds)
      .then(result => {
        if (cancelled) return;
        setLiveCustomers(result.rows);
        onDataReady?.({
          headers: ['Customer', 'Total Outstanding (₹)', '0–30 days (₹)', '31–60 days (₹)', '61–90 days (₹)', '90+ days (₹)', 'Last Payment'],
          rows: result.rows.map(r => [r.name, r.total, r.b0_30, r.b31_60, r.b61_90, r.b90p, r.lastPayment]),
        });
      })
      .catch(err => {
        if (!cancelled) onAction(err instanceof Error ? err.message : 'Failed to load receivables ageing.', 'error');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [dateRange, customBounds?.from, customBounds?.to, onAction, onDataReady]);

  const customers = liveCustomers;
  const totals = {
    b0_30:  customers.reduce((s, c) => s + c.b0_30, 0),
    b31_60: customers.reduce((s, c) => s + c.b31_60, 0),
    b61_90: customers.reduce((s, c) => s + c.b61_90, 0),
    b90p:   customers.reduce((s, c) => s + c.b90p, 0),
    total:  customers.reduce((s, c) => s + c.total, 0),
  };

  const counts = {
    b0_30:  customers.filter(c => c.b0_30 > 0).length,
    b31_60: customers.filter(c => c.b31_60 > 0).length,
    b61_90: customers.filter(c => c.b61_90 > 0).length,
    b90p:   customers.filter(c => c.b90p > 0).length,
  };

  const sharePct = (amount: number) => (totals.total > 0 ? Math.round((amount / totals.total) * 100) : 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Bucket KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
        {buckets.map((b) => {
          const pct = sharePct(totals[b.key]);
          return (
            <div key={b.key} style={{ background: b.light, border: `1px solid ${b.bg}`, borderRadius: 10, padding: '16px 18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: b.color }}>{b.label}</div>
                <span style={{ background: b.bg, color: b.color, fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20 }}>
                  {counts[b.key]} customers
                </span>
              </div>
              <div style={{ fontSize: 22, fontWeight: 700, color: b.color }}>{fmtTotal(totals[b.key])}</div>
              <div style={{ marginTop: 8, height: 4, background: '#E2E8F0', borderRadius: 2 }}>
                <div style={{ width: `${pct}%`, height: '100%', background: b.color, borderRadius: 2 }} />
              </div>
              <div style={{ fontSize: 11, color: b.color, marginTop: 4 }}>{pct}% of total</div>
            </div>
          );
        })}
      </div>

      {/* Total outstanding summary */}
      <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 12, color: '#64748B', fontWeight: 500 }}>Total Outstanding Receivables ({periodLabel})</div>
          <div style={{ fontSize: 26, fontWeight: 700, color: '#0F2A44', marginTop: 2 }}>{fmtTotal(totals.total)}</div>
        </div>
        <div style={{ display: 'flex', gap: 24 }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: '#64748B' }}>Customers</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: '#0F172A' }}>{customers.length}</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: '#64748B' }}>Overdue (61+ days)</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: '#0F2A44' }}>{fmtTotal(totals.b61_90 + totals.b90p)}</div>
          </div>
        </div>
      </div>

      {/* Ageing Table */}
      <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ background: '#F6F8FA' }}>
              <th style={{ padding: '10px 12px', textAlign: 'left', fontWeight: 600, fontSize: 12, color: '#64748B', borderBottom: '1px solid #E2E8F0' }}>Customer</th>
              <th style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 600, fontSize: 12, color: '#64748B', borderBottom: '1px solid #E2E8F0' }}>Total Outstanding</th>
              {buckets.map(b => (
                <th key={b.key} style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 600, fontSize: 12, color: b.color, borderBottom: '1px solid #E2E8F0' }}>
                  {b.key === 'b0_30' ? '0–30 days' : b.key === 'b31_60' ? '31–60 days' : b.key === 'b61_90' ? '61–90 days' : '90+ days'}
                </th>
              ))}
              <th style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 600, fontSize: 12, color: '#64748B', borderBottom: '1px solid #E2E8F0' }}>Last Payment</th>
            </tr>
          </thead>
          <tbody>
            {customers.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: 36, textAlign: 'center', color: '#64748B' }}>
                  {loading ? 'Loading receivables…' : 'No outstanding receivables as of this period.'}
                </td>
              </tr>
            ) : customers.map((row, i) => {
              const isHovered = hoveredRow === i;
              const hasCritical = row.b90p > 0;
              return (
                <tr
                  key={i}
                  style={{ background: hasCritical ? '#F6F8FA' : isHovered ? '#F6F8FA' : '#FFFFFF', transition: 'background 0.15s', cursor: 'default' }}
                  onMouseEnter={() => setHoveredRow(i)}
                  onMouseLeave={() => setHoveredRow(null)}
                >
                  <td style={{ padding: '9px 12px', color: '#0F172A', fontWeight: 500, borderBottom: '1px solid #F1F5F9' }}>
                    {row.name}
                    {hasCritical && (
                      <span style={{ marginLeft: 8, background: '#E8EDF2', color: '#0F2A44', fontSize: 11, fontWeight: 600, padding: '1px 6px', borderRadius: 10 }}>OVERDUE</span>
                    )}
                  </td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', fontWeight: 600, color: '#0F2A44', borderBottom: '1px solid #F1F5F9' }}>{fmtTotal(row.total)}</td>
                  {buckets.map(b => {
                    const val = row[b.key as BucketKey];
                    return (
                      <td key={b.key} style={{ padding: '9px 12px', textAlign: 'right', color: val > 0 ? b.color : '#CBD5E1', fontWeight: val > 0 ? 500 : 400, borderBottom: '1px solid #F1F5F9' }}>
                        {fmt(val)}
                      </td>
                    );
                  })}
                  <td style={{ padding: '9px 12px', textAlign: 'right', color: '#64748B', fontSize: 12, borderBottom: '1px solid #F1F5F9' }}>{row.lastPayment}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr style={{ background: '#F6F8FA' }}>
              <td style={{ padding: '10px 12px', fontWeight: 700, color: '#0F172A' }}>Total</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#0F2A44' }}>{fmtTotal(totals.total)}</td>
              {buckets.map(b => (
                <td key={b.key} style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: b.color }}>{fmtTotal(totals[b.key])}</td>
              ))}
              <td style={{ padding: '10px 12px' }} />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
