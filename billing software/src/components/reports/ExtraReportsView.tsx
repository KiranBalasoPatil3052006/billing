import { useEffect, useState } from 'react';
import { accountingService } from '../../services/accountingService';
import { billingService } from '../../services/billingService';
import { inventoryService } from '../../services/inventoryService';
import { purchaseService } from '../../services/purchaseService';
import { customerService } from '../../services/customerService';
import {
  parseBusinessDate,
  reportService,
  windowForRange,
  type CustomDateBounds,
  type ReportRange,
} from '../../services/reportService';
import { roundMoney } from '../../domain/calculations';
import type { ReportId } from './ReportsPage';

export interface ReportExportPayload {
  headers: string[];
  rows: Array<Array<string | number>>;
}

export const EXTRA_REPORT_IDS: ReportId[] = [
  'sales-by-item',
  'monthly-sales-trend',
  'purchase-summary',
  'purchase-by-supplier',
  'purchase-by-item',
  'profit-loss',
  'balance-sheet',
  'cash-flow',
  'gstr1',
  'gst-input-output',
  'stock-summary',
  'low-stock',
  'stock-movement',
  'item-profitability',
  'payables-ageing',
  'customer-statement',
];

interface Props {
  reportId: ReportId;
  dateRange: ReportRange;
  customBounds?: CustomDateBounds;
  periodLabel: string;
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  onDataReady: (payload: ReportExportPayload) => void;
}

const fmt = (n: number) => '₹' + roundMoney(n).toLocaleString('en-IN');

export default function ExtraReportsView({ reportId, dateRange, customBounds, periodLabel, onAction, onDataReady }: Props) {
  const [loading, setLoading] = useState(true);
  const [kpis, setKpis] = useState<Array<{ label: string; value: string; color?: string }>>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Array<Array<string | number>>>([]);
  const [customers, setCustomers] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');

  useEffect(() => {
    if (reportId !== 'customer-statement') return;
    customerService.listCustomers()
      .then(list => {
        setCustomers(list.map(c => ({ id: c.id, name: c.name })));
        if (list.length > 0) setSelectedCustomerId(prev => prev || list[0].id);
      })
      .catch(err => onAction(err instanceof Error ? err.message : 'Failed to load customers.', 'error'));
  }, [reportId, onAction]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const win = windowForRange(dateRange, customBounds);
    const inWin = (d: string) => {
      const t = parseBusinessDate(d).getTime();
      return t >= win.from.getTime() && t <= win.to.getTime();
    };

    const load = async (): Promise<{ k: typeof kpis; h: string[]; r: Array<Array<string | number>> }> => {
      switch (reportId) {
        case 'sales-by-item': {
          const invoices = (await billingService.listInvoices()).filter(i => i.status !== 'cancelled' && i.status !== 'draft' && inWin(i.date));
          const map = new Map<string, { name: string; qty: number; revenue: number; gst: number }>();
          for (const inv of invoices) {
            for (const it of inv.items) {
              const cur = map.get(it.description) ?? { name: it.description, qty: 0, revenue: 0, gst: 0 };
              const sub = it.qty * it.rate;
              cur.qty += it.qty;
              cur.revenue += sub;
              cur.gst += sub * (it.gstPct / 100);
              map.set(it.description, cur);
            }
          }
          const list = [...map.values()].sort((a, b) => b.revenue - a.revenue);
          return {
            k: [
              { label: 'Unique Items Sold', value: String(list.length), color: '#0F2A44' },
              { label: 'Total Quantity', value: String(roundMoney(list.reduce((s, x) => s + x.qty, 0))) },
              { label: 'Taxable Revenue', value: fmt(list.reduce((s, x) => s + x.revenue, 0)), color: '#0F2A44' },
            ],
            h: ['Item', 'Qty Sold', 'Taxable Revenue (₹)', 'Est. GST (₹)'],
            r: list.map(x => [x.name, roundMoney(x.qty), roundMoney(x.revenue), roundMoney(x.gst)]),
          };
        }

        case 'monthly-sales-trend': {
          const invoices = (await billingService.listInvoices()).filter(i => i.status !== 'cancelled' && i.status !== 'draft');
          const map = new Map<string, { label: string; count: number; sales: number; gst: number }>();
          for (const inv of invoices) {
            const dt = parseBusinessDate(inv.date);
            if (dt.getTime() === 0) continue;
            const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
            const cur = map.get(key) ?? { label: dt.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }), count: 0, sales: 0, gst: 0 };
            cur.count += 1;
            cur.sales += inv.total;
            cur.gst += inv.gstAmount;
            map.set(key, cur);
          }
          const list = [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v);
          return {
            k: [
              { label: 'Active Months', value: String(list.length) },
              { label: 'Total Invoices', value: String(list.reduce((s, x) => s + x.count, 0)) },
              { label: 'Cumulative Sales', value: fmt(list.reduce((s, x) => s + x.sales, 0)), color: '#0F2A44' },
            ],
            h: ['Month', 'Invoices', 'Net Sales (₹)', 'GST Collected (₹)'],
            r: list.map(x => [x.label, x.count, roundMoney(x.sales), roundMoney(x.gst)]),
          };
        }

        case 'purchase-summary': {
          const pos = (await purchaseService.listPurchases()).filter(p => p.status !== 'cancelled' && p.lifecycle !== 'DRAFT' && inWin(p.date));
          return {
            k: [
              { label: 'Purchase Orders', value: String(pos.length) },
              { label: 'Total Purchases', value: fmt(pos.reduce((s, p) => s + p.total, 0)), color: '#0F2A44' },
              { label: 'Total Balance Due', value: fmt(pos.reduce((s, p) => s + p.balance, 0)), color: '#0F2A44' },
            ],
            h: ['PO ID', 'Date', 'Supplier', 'Status', 'Subtotal (₹)', 'GST (₹)', 'Total (₹)', 'Balance (₹)'],
            r: pos.map(p => [p.id, p.date, p.supplier, p.status, roundMoney(p.subtotal), roundMoney(p.gstAmount), roundMoney(p.total), roundMoney(p.balance)]),
          };
        }

        case 'purchase-by-supplier': {
          const pos = (await purchaseService.listPurchases()).filter(p => p.status !== 'cancelled' && p.lifecycle !== 'DRAFT' && inWin(p.date));
          const map = new Map<string, { name: string; count: number; total: number; paid: number; bal: number }>();
          for (const po of pos) {
            const cur = map.get(po.supplier) ?? { name: po.supplier, count: 0, total: 0, paid: 0, bal: 0 };
            cur.count += 1;
            cur.total += po.total;
            cur.paid += po.paid;
            cur.bal += po.balance;
            map.set(po.supplier, cur);
          }
          const list = [...map.values()].sort((a, b) => b.total - a.total);
          return {
            k: [
              { label: 'Suppliers', value: String(list.length) },
              { label: 'Total Spend', value: fmt(list.reduce((s, x) => s + x.total, 0)), color: '#0F2A44' },
              { label: 'Pending Payable', value: fmt(list.reduce((s, x) => s + x.bal, 0)), color: '#0F2A44' },
            ],
            h: ['Supplier', 'Orders', 'Total Purchases (₹)', 'Paid (₹)', 'Balance (₹)'],
            r: list.map(x => [x.name, x.count, roundMoney(x.total), roundMoney(x.paid), roundMoney(x.bal)]),
          };
        }

        case 'purchase-by-item': {
          const pos = (await purchaseService.listPurchases()).filter(p => p.status !== 'cancelled' && p.lifecycle !== 'DRAFT' && inWin(p.date));
          const map = new Map<string, { name: string; qty: number; amount: number }>();
          for (const po of pos) {
            for (const it of po.items) {
              const cur = map.get(it.name) ?? { name: it.name, qty: 0, amount: 0 };
              cur.qty += it.qty;
              cur.amount += it.qty * it.rate;
              map.set(it.name, cur);
            }
          }
          const list = [...map.values()].sort((a, b) => b.amount - a.amount);
          return {
            k: [
              { label: 'Unique Items', value: String(list.length) },
              { label: 'Total Qty Purchased', value: String(roundMoney(list.reduce((s, x) => s + x.qty, 0))) },
              { label: 'Total Spend (ex-GST)', value: fmt(list.reduce((s, x) => s + x.amount, 0)), color: '#0F2A44' },
            ],
            h: ['Item', 'Qty Purchased', 'Taxable Spend (₹)'],
            r: list.map(x => [x.name, roundMoney(x.qty), roundMoney(x.amount)]),
          };
        }

        case 'profit-loss': {
          const accts = accountingService.listAccounts();
          const income = roundMoney(accts.filter(a => a.type === 'income').reduce((s, a) => s + a.balance, 0));
          const expenses = roundMoney(accts.filter(a => a.type === 'expense').reduce((s, a) => s + a.balance, 0));
          return {
            k: [
              { label: 'Total Income', value: fmt(income), color: '#0F2A44' },
              { label: 'Total Expenses', value: fmt(expenses), color: '#0F2A44' },
              { label: 'Net Profit / (Loss)', value: fmt(income - expenses), color: income >= expenses ? '#0F2A44' : '#0F2A44' },
            ],
            h: ['Code', 'Account', 'Type', 'Group', 'Balance (₹)'],
            r: accts.filter(a => a.type === 'income' || a.type === 'expense').map(a => [a.code, a.name, a.type, a.group, roundMoney(a.balance)]),
          };
        }

        case 'balance-sheet': {
          const accts = accountingService.listAccounts();
          const assets = roundMoney(accts.filter(a => a.type === 'asset').reduce((s, a) => s + a.balance, 0));
          const liab = roundMoney(accts.filter(a => a.type === 'liability').reduce((s, a) => s + a.balance, 0));
          const eq = roundMoney(
            accts.filter(a => a.type === 'equity').reduce((s, a) => s + a.balance, 0) +
            accts.filter(a => a.type === 'income').reduce((s, a) => s + a.balance, 0) -
            accts.filter(a => a.type === 'expense').reduce((s, a) => s + a.balance, 0)
          );
          return {
            k: [
              { label: 'Assets', value: fmt(assets), color: '#1D5FA7' },
              { label: 'Liabilities', value: fmt(liab), color: '#0F2A44' },
              { label: 'Equity (incl. Profit)', value: fmt(eq), color: '#0F2A44' },
            ],
            h: ['Code', 'Account', 'Type', 'Group', 'Balance (₹)'],
            r: accts.filter(a => a.type !== 'income' && a.type !== 'expense').map(a => [a.code, a.name, a.type, a.group, roundMoney(a.balance)]),
          };
        }

        case 'cash-flow': {
          const txs = accountingService.listTransactions().filter(t => inWin(t.date));
          const cashNames = new Set(
            accountingService.listAccounts().filter(a => a.group === 'cash' || a.group === 'bank').map(a => a.name)
          );
          let inflow = 0;
          let outflow = 0;
          const out: Array<Array<string | number>> = [];
          for (const tx of txs) {
            for (const line of tx.entries) {
              if (!cashNames.has(line.account)) continue;
              inflow += line.debit;
              outflow += line.credit;
              out.push([tx.date, tx.id, line.account, tx.narration, roundMoney(line.debit), roundMoney(line.credit)]);
            }
          }
          return {
            k: [
              { label: 'Cash & Bank Inflow', value: fmt(inflow), color: '#0F2A44' },
              { label: 'Cash & Bank Outflow', value: fmt(outflow), color: '#0F2A44' },
              { label: 'Net Cash Flow', value: fmt(inflow - outflow), color: inflow >= outflow ? '#0F2A44' : '#0F2A44' },
            ],
            h: ['Date', 'JE ID', 'Account', 'Narration', 'Inflow (₹)', 'Outflow (₹)'],
            r: out,
          };
        }

        case 'gstr1': {
          const invoices = (await billingService.listInvoices()).filter(i => i.status !== 'cancelled' && i.status !== 'draft' && inWin(i.date));
          return {
            k: [
              { label: 'Invoices', value: String(invoices.length) },
              { label: 'Taxable Value', value: fmt(invoices.reduce((s, i) => s + Math.max(0, i.subtotal - i.discount), 0)) },
              { label: 'Output GST', value: fmt(invoices.reduce((s, i) => s + i.gstAmount, 0)), color: '#0F2A44' },
            ],
            h: ['Invoice No', 'Date', 'Customer', 'GSTIN', 'Taxable Value (₹)', 'GST (₹)', 'Invoice Total (₹)'],
            r: invoices.map(i => [i.id, i.date, i.customer, i.gstin || '—', roundMoney(Math.max(0, i.subtotal - i.discount)), roundMoney(i.gstAmount), roundMoney(i.total)]),
          };
        }

        case 'gst-input-output': {
          const gst = await reportService.getGST(dateRange, customBounds);
          return {
            k: [
              { label: 'Output GST (Sales)', value: fmt(gst.outputGST), color: '#0F2A44' },
              { label: 'Input GST (ITC)', value: fmt(gst.inputGST), color: '#0F2A44' },
              { label: 'Net Payable / (Credit)', value: fmt(gst.netGSTPayable), color: gst.netGSTPayable > 0 ? '#0F2A44' : '#0F2A44' },
            ],
            h: ['Category', 'Taxable Amount (₹)', 'GST Amount (₹)'],
            r: [
              ['Outward Supplies (Output GST)', gst.taxableSales, gst.outputGST],
              ['Inward Supplies (Input Tax Credit)', gst.taxablePurchases, gst.inputGST],
              ['Net GST Payable', '', gst.netGSTPayable],
            ],
          };
        }

        case 'stock-summary': {
          const items = await inventoryService.listProducts();
          const stockVal = items.reduce((s, p) => s + p.stock * p.purchaseRate, 0);
          return {
            k: [
              { label: 'Total SKUs', value: String(items.length) },
              { label: 'Total Units', value: String(roundMoney(items.reduce((s, p) => s + p.stock, 0))) },
              { label: 'Inventory Value', value: fmt(stockVal), color: '#0F2A44' },
            ],
            h: ['SKU', 'Item', 'Category', 'Stock', 'Unit', 'Purchase Rate (₹)', 'Selling Price (₹)', 'Stock Value (₹)'],
            r: items.map(p => [p.sku, p.name, p.category, p.stock, p.unit, p.purchaseRate, p.sellingRate, roundMoney(p.stock * p.purchaseRate)]),
          };
        }

        case 'low-stock': {
          const items = await inventoryService.getLowStockProducts();
          return {
            k: [
              { label: 'Low / Out of Stock SKUs', value: String(items.length), color: items.length > 0 ? '#0F2A44' : '#0F2A44' },
              { label: 'Out of Stock', value: String(items.filter(p => p.stock <= 0).length), color: '#0F2A44' },
            ],
            h: ['SKU', 'Item', 'Current Stock', 'Min Stock', 'Shortfall', 'Unit', 'Purchase Rate (₹)'],
            r: items.map(p => [p.sku, p.name, p.stock, p.minStock, Math.max(0, p.minStock - p.stock), p.unit, p.purchaseRate]),
          };
        }

        case 'stock-movement': {
          const movements = (await inventoryService.listStockMovements()).filter(m => inWin(m.date));
          return {
            k: [{ label: 'Movements in Period', value: String(movements.length), color: '#0F2A44' }],
            h: ['Date', 'Product ID', 'Type', 'Qty Change', 'Reference', 'Reason'],
            r: movements.map(m => [m.date, m.productId, m.type, m.quantity, m.reference ?? '—', m.reason ?? '—']),
          };
        }

        case 'item-profitability': {
          const items = await inventoryService.listProducts();
          return {
            k: [
              { label: 'Tracked Items', value: String(items.length) },
              {
                label: 'Avg Gross Margin',
                value:
                  items.length > 0
                    ? `${(items.reduce((s, p) => s + (p.sellingRate > 0 ? ((p.sellingRate - p.purchaseRate) / p.sellingRate) * 100 : 0), 0) / items.length).toFixed(1)}%`
                    : '0.0%',
                color: '#0F2A44',
              },
            ],
            h: ['SKU', 'Item', 'Purchase Rate (₹)', 'Selling Price (₹)', 'Profit / Unit (₹)', 'Gross Margin %'],
            r: items.map(p => {
              const profit = roundMoney(p.sellingRate - p.purchaseRate);
              const margin = p.sellingRate > 0 ? Number(((profit / p.sellingRate) * 100).toFixed(1)) : 0;
              return [p.sku, p.name, p.purchaseRate, p.sellingRate, profit, margin];
            }),
          };
        }

        case 'payables-ageing': {
          const now = new Date();
          const asOf = win.to.getTime() < now.getTime() ? win.to : now;
          const pos = (await purchaseService.listPurchases()).filter(
            p => p.status !== 'cancelled' && p.lifecycle !== 'DRAFT' && p.balance > 0.009 && parseBusinessDate(p.date).getTime() <= win.to.getTime()
          );
          const map = new Map<string, { name: string; b0: number; b31: number; b61: number; b90: number; total: number }>();
          for (const po of pos) {
            const cur = map.get(po.supplier) ?? { name: po.supplier, b0: 0, b31: 0, b61: 0, b90: 0, total: 0 };
            const age = Math.max(0, Math.floor((asOf.getTime() - parseBusinessDate(po.date).getTime()) / (1000 * 60 * 60 * 24)));
            if (age <= 30) cur.b0 += po.balance;
            else if (age <= 60) cur.b31 += po.balance;
            else if (age <= 90) cur.b61 += po.balance;
            else cur.b90 += po.balance;
            cur.total += po.balance;
            map.set(po.supplier, cur);
          }
          const list = [...map.values()].sort((a, b) => b.total - a.total);
          return {
            k: [
              { label: 'Suppliers Owed', value: String(list.length) },
              { label: 'Total Payables', value: fmt(list.reduce((s, x) => s + x.total, 0)), color: '#0F2A44' },
            ],
            h: ['Supplier', 'Total Payable (₹)', '0–30 days (₹)', '31–60 days (₹)', '61–90 days (₹)', '90+ days (₹)'],
            r: list.map(x => [x.name, roundMoney(x.total), roundMoney(x.b0), roundMoney(x.b31), roundMoney(x.b61), roundMoney(x.b90)]),
          };
        }

        case 'customer-statement': {
          if (!selectedCustomerId) {
            return { k: [], h: ['Date', 'Reference', 'Type', 'Debit (₹)', 'Credit (₹)', 'Balance (₹)'], r: [] };
          }
          const customer = await customerService.getCustomer(selectedCustomerId);
          const txs = customer?.transactions ?? [];
          return {
            k: [
              { label: 'Customer', value: customer?.name ?? '—', color: '#0F2A44' },
              { label: 'Total Business', value: fmt(customer?.totalBusiness ?? 0) },
              { label: 'Outstanding', value: fmt(customer?.outstanding ?? 0), color: (customer?.outstanding ?? 0) > 0 ? '#0F2A44' : '#0F2A44' },
            ],
            h: ['Date', 'Reference', 'Type', 'Amount (₹)', 'Balance (₹)'],
            r: txs.map(t => [t.date, t.ref, t.type, roundMoney(t.amount), roundMoney(t.balance)]),
          };
        }

        default:
          return { k: [], h: [], r: [] };
      }
    };

    load()
      .then(({ k, h, r }) => {
        if (cancelled) return;
        setKpis(k);
        setHeaders(h);
        setRows(r);
        onDataReady({ headers: h, rows: r });
      })
      .catch(err => {
        if (!cancelled) onAction(err instanceof Error ? err.message : 'Failed to load report.', 'error');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [reportId, dateRange, customBounds?.from, customBounds?.to, selectedCustomerId, onAction, onDataReady]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {reportId === 'customer-statement' && (
        <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <label htmlFor="cust-stmt-select" style={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>Select Customer:</label>
          <select
            id="cust-stmt-select"
            value={selectedCustomerId}
            onChange={e => setSelectedCustomerId(e.target.value)}
            style={{ height: 34, padding: '0 10px', border: '1px solid #E2E8F0', borderRadius: 6, fontSize: 13, minWidth: 240 }}
          >
            {customers.length === 0 && <option value="">No customers found</option>}
            {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      )}

      {kpis.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(4, kpis.length)}, 1fr)`, gap: 14 }}>
          {kpis.map(k => (
            <div key={k.label} style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '16px 18px' }}>
              <div style={{ fontSize: 12, color: '#64748B', marginBottom: 6, fontWeight: 500 }}>{k.label}</div>
              <div style={{ fontSize: 21, fontWeight: 700, color: k.color ?? '#0F172A' }}>{k.value}</div>
            </div>
          ))}
        </div>
      )}

      <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
        <div style={{ padding: '12px 16px', background: '#F6F8FA', borderBottom: '1px solid #E2E8F0', fontSize: 12.5, fontWeight: 600, color: '#334155' }}>
          {rows.length} row{rows.length === 1 ? '' : 's'} · {periodLabel}
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#F6F8FA' }}>
                {headers.map(h => (
                  <th key={h} style={{ padding: '10px 12px', textAlign: 'left', fontWeight: 600, fontSize: 12, color: '#64748B', borderBottom: '1px solid #E2E8F0', whiteSpace: 'nowrap' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={Math.max(1, headers.length)} style={{ padding: 32, textAlign: 'center', color: '#64748B' }}>Loading report…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={Math.max(1, headers.length)} style={{ padding: 32, textAlign: 'center', color: '#64748B' }}>No records found for this report and period.</td></tr>
              ) : rows.map((r, ri) => (
                <tr key={ri} style={{ borderBottom: '1px solid #F1F5F9' }}>
                  {r.map((cell, ci) => (
                    <td key={ci} style={{ padding: '9px 12px', color: '#0F172A', whiteSpace: 'nowrap' }}>
                      {typeof cell === 'number' ? cell.toLocaleString('en-IN') : cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
