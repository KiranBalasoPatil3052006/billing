import { useEffect, useState } from 'react';
import { reportService, type CustomDateBounds, type ReportRange } from '../../services/reportService';
import { settingsService } from '../../services/settingsService';
import { roundMoney } from '../../domain/calculations';
import type { ReportExportPayload } from './ExtraReportsView';

interface GSTSummaryProps {
  dateRange: ReportRange;
  customBounds?: CustomDateBounds;
  periodLabel: string;
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  onDataReady?: (payload: ReportExportPayload) => void;
}

function fmt(n: number) {
  return '₹' + n.toLocaleString('en-IN');
}

export default function GSTSummary({ dateRange, customBounds, periodLabel, onAction, onDataReady }: GSTSummaryProps) {
  const [hoveredBtn, setHoveredBtn] = useState(false);
  const [liveGST, setLiveGST] = useState({ taxableSales: 0, outputGST: 0, taxablePurchases: 0, inputGST: 0 });
  const [loading, setLoading] = useState(true);

  const company = settingsService.getCompany();
  const tax = settingsService.getTax();
  const gstin = tax.gstin || company.gstin || 'Not configured';
  const companyLabel = company.name ? `${company.name}${company.businessType ? ` — ${company.businessType}` : ''}` : 'Murali Traders';

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    reportService.getGST(dateRange, customBounds)
      .then(result => {
        if (cancelled) return;
        setLiveGST(result);
        const outCgst = roundMoney(result.outputGST / 2);
        const outSgst = roundMoney(result.outputGST - outCgst);
        const inCgst = roundMoney(result.inputGST / 2);
        const inSgst = roundMoney(result.inputGST - inCgst);
        onDataReady?.({
          headers: ['Section', 'Taxable Value (₹)', 'CGST (₹)', 'SGST (₹)', 'IGST (₹)', 'Total GST (₹)'],
          rows: [
            ['Outward Taxable Supplies', result.taxableSales, outCgst, outSgst, 0, result.outputGST],
            ['Eligible ITC (Domestic Purchases)', result.taxablePurchases, inCgst, inSgst, 0, result.inputGST],
            ['Net GST Payable', '', Math.max(0, roundMoney(outCgst - inCgst)), Math.max(0, roundMoney(outSgst - inSgst)), 0, Math.max(0, roundMoney(result.outputGST - result.inputGST))],
          ],
        });
      })
      .catch(err => {
        if (!cancelled) onAction(err instanceof Error ? err.message : 'Failed to load GST summary.', 'error');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [dateRange, customBounds?.from, customBounds?.to, onAction, onDataReady]);

  const outputCGST = roundMoney(liveGST.outputGST / 2);
  const outputSGST = roundMoney(liveGST.outputGST - outputCGST);
  const itcCGST = roundMoney(liveGST.inputGST / 2);
  const itcSGST = roundMoney(liveGST.inputGST - itcCGST);

  const netCGST = Math.max(0, roundMoney(outputCGST - itcCGST));
  const netSGST = Math.max(0, roundMoney(outputSGST - itcSGST));
  const netPayable = roundMoney(netCGST + netSGST);

  const outwardRows = [
    { desc: '(a) Taxable Supplies (other than zero rated, nil rated and exempted)', taxable: liveGST.taxableSales, cgst: outputCGST, sgst: outputSGST, igst: 0 },
    { desc: '(b) Zero Rated Supplies', taxable: 0, cgst: 0, sgst: 0, igst: 0 },
    { desc: '(c) Other Exempt Supplies', taxable: 0, cgst: 0, sgst: 0, igst: 0 },
    { desc: '(d) Non-GST Outward Supplies', taxable: 0, cgst: 0, sgst: 0, igst: 0 },
  ];

  const itcRows = [
    { desc: '(A) Import of Goods', igst: 0, cgst: 0, sgst: 0 },
    { desc: '(B) Import of Services', igst: 0, cgst: 0, sgst: 0 },
    { desc: '(C) Inward supplies liable to reverse charge', igst: 0, cgst: 0, sgst: 0 },
    { desc: '(D) ITC on Inward Supplies (domestic)', igst: 0, cgst: itcCGST, sgst: itcSGST },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Info bar */}
      <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '12px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>
          Period: <span style={{ color: '#0F2A44' }}>{periodLabel}</span>
          {loading && <span style={{ marginLeft: 10, color: '#64748B', fontWeight: 400 }}>Loading…</span>}
        </div>
        <div style={{ fontSize: 12, color: '#64748B' }}>
          GSTIN: <strong style={{ color: '#0F172A', fontFamily: 'monospace' }}>{gstin}</strong>
        </div>
      </div>

      {/* GSTR-3B Header */}
      <div style={{ background: '#0F2A44', color: '#FFFFFF', borderRadius: 10, padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 700 }}>FORM GSTR-3B (Working Summary)</div>
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 2 }}>Summary Return — {periodLabel}</div>
        </div>
        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)' }}>{companyLabel}</div>
      </div>

      {/* Table 3.1 — Outward Supplies */}
      <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
        <div style={{ padding: '12px 16px', background: '#F6F8FA', borderBottom: '1px solid #E2E8F0' }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>3.1 Details of Outward Supplies and Inward Supplies liable to reverse charge</span>
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ background: '#F6F8FA' }}>
              {['Nature of Supplies', 'Total Taxable Value', 'Integrated Tax', 'Central Tax', 'State/UT Tax', 'Cess'].map(h => (
                <th key={h} style={{ padding: '10px 12px', textAlign: h === 'Nature of Supplies' ? 'left' : 'right', fontWeight: 600, fontSize: 12, color: '#64748B', borderBottom: '1px solid #E2E8F0' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {outwardRows.map((row, i) => (
              <tr key={i} style={{ borderBottom: '1px solid #F1F5F9' }}>
                <td style={{ padding: '9px 12px', color: '#334155', maxWidth: 320 }}>{row.desc}</td>
                <td style={{ padding: '9px 12px', textAlign: 'right', color: '#0F172A', fontWeight: row.taxable > 0 ? 500 : 400 }}>{row.taxable > 0 ? fmt(row.taxable) : '—'}</td>
                <td style={{ padding: '9px 12px', textAlign: 'right', color: '#64748B' }}>{row.igst > 0 ? fmt(row.igst) : '—'}</td>
                <td style={{ padding: '9px 12px', textAlign: 'right', color: '#0F2A44', fontWeight: row.cgst > 0 ? 500 : 400 }}>{row.cgst > 0 ? fmt(row.cgst) : '—'}</td>
                <td style={{ padding: '9px 12px', textAlign: 'right', color: '#0F2A44', fontWeight: row.sgst > 0 ? 500 : 400 }}>{row.sgst > 0 ? fmt(row.sgst) : '—'}</td>
                <td style={{ padding: '9px 12px', textAlign: 'right', color: '#64748B' }}>—</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr style={{ background: '#EEF4FB' }}>
              <td style={{ padding: '10px 12px', fontWeight: 700, color: '#0F172A' }}>(e) Total Outward Taxable Supplies</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#0F172A' }}>{fmt(liveGST.taxableSales)}</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#64748B' }}>—</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#0F2A44' }}>{fmt(outputCGST)}</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#0F2A44' }}>{fmt(outputSGST)}</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#64748B' }}>—</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Table 4 — Eligible ITC */}
      <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
        <div style={{ padding: '12px 16px', background: '#F6F8FA', borderBottom: '1px solid #E2E8F0' }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>4. Eligible ITC (Input Tax Credit)</span>
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ background: '#F6F8FA' }}>
              {['Details', 'Integrated Tax (IGST)', 'Central Tax (CGST)', 'State/UT Tax (SGST)', 'Cess'].map(h => (
                <th key={h} style={{ padding: '10px 12px', textAlign: h === 'Details' ? 'left' : 'right', fontWeight: 600, fontSize: 12, color: '#64748B', borderBottom: '1px solid #E2E8F0' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {itcRows.map((row, i) => (
              <tr key={i} style={{ borderBottom: '1px solid #F1F5F9' }}>
                <td style={{ padding: '9px 12px', color: '#334155' }}>{row.desc}</td>
                <td style={{ padding: '9px 12px', textAlign: 'right', color: '#1D5FA7' }}>—</td>
                <td style={{ padding: '9px 12px', textAlign: 'right', color: '#1D5FA7', fontWeight: row.cgst > 0 ? 500 : 400 }}>{row.cgst > 0 ? fmt(row.cgst) : '—'}</td>
                <td style={{ padding: '9px 12px', textAlign: 'right', color: '#1D5FA7', fontWeight: row.sgst > 0 ? 500 : 400 }}>{row.sgst > 0 ? fmt(row.sgst) : '—'}</td>
                <td style={{ padding: '9px 12px', textAlign: 'right', color: '#64748B' }}>—</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr style={{ background: '#F1F5F9' }}>
              <td style={{ padding: '10px 12px', fontWeight: 700, color: '#0F172A' }}>Total Available ITC</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#0F2A44' }}>{fmt(0)}</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#0F2A44' }}>{fmt(itcCGST)}</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#0F2A44' }}>{fmt(itcSGST)}</td>
              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#64748B' }}>—</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Tax Payable Summary */}
      <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '20px' }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#0F172A', marginBottom: 16 }}>Tax Payable Summary</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 0, border: '1px solid #E2E8F0', borderRadius: 8, overflow: 'hidden' }}>
          {[
            { label: 'CGST', output: outputCGST, itc: itcCGST, net: netCGST },
            { label: 'SGST', output: outputSGST, itc: itcSGST, net: netSGST },
            { label: 'IGST', output: 0, itc: 0, net: 0 },
          ].map((col, i) => (
            <div key={i} style={{ padding: '16px', borderRight: i < 2 ? '1px solid #E2E8F0' : undefined }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#0F2A44', marginBottom: 12, textAlign: 'center' }}>{col.label}</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span style={{ fontSize: 12, color: '#64748B' }}>Output Tax</span>
                <span style={{ fontSize: 13, fontWeight: 500, color: '#0F172A' }}>{fmt(col.output)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span style={{ fontSize: 12, color: '#64748B' }}>Less: ITC</span>
                <span style={{ fontSize: 13, fontWeight: 500, color: '#1D5FA7' }}>({fmt(col.itc)})</span>
              </div>
              <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: 8, display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: '#0F172A' }}>Net Payable</span>
                <span style={{ fontSize: 15, fontWeight: 700, color: col.net > 0 ? '#0F2A44' : '#1D5FA7' }}>{col.net > 0 ? fmt(col.net) : 'Nil'}</span>
              </div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 16, background: netPayable > 0 ? '#F1F5F9' : '#F1F5F9', borderRadius: 8, padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: '#0F172A' }}>Total Net GST Payable for {periodLabel}</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: netPayable > 0 ? '#0F2A44' : '#1D5FA7' }}>{netPayable > 0 ? fmt(netPayable) : 'NIL'}</div>
        </div>
        <div style={{ marginTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div style={{ fontSize: 12, color: '#64748B' }}>
            Note: Intra-state CGST/SGST split shown. Export or print this summary for official filing on the GST portal (direct e-filing is not connected).
          </div>
          <button
            onClick={() => window.print()}
            onMouseEnter={() => setHoveredBtn(true)}
            onMouseLeave={() => setHoveredBtn(false)}
            style={{
              padding: '9px 22px',
              background: hoveredBtn ? '#0A1E31' : '#0F2A44',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: 8,
              fontSize: 13.5,
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'background 0.15s',
              whiteSpace: 'nowrap',
            }}
          >
            Print Working Summary
          </button>
        </div>
      </div>
    </div>
  );
}
