import { useMemo, useState } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend,
} from 'recharts'
import { accountingService } from '../../services/accountingService'
import { parseBusinessDate } from '../../services/reportService'
import { roundMoney } from '../../domain/calculations'

interface Props {
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
}

const fmtAxis = (v: number) => {
  if (Math.abs(v) >= 100000) return `₹${(v / 100000).toFixed(1)}L`
  if (Math.abs(v) >= 1000) return `₹${(v / 1000).toFixed(0)}K`
  return `₹${v}`
}

const fmtLakhs = (v: number) => {
  const sign = v < 0 ? '−' : ''
  return `${sign}₹${(Math.abs(v) / 100000).toFixed(2)}L`
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: '#FFFFFF', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 14px', boxShadow: '0 4px 16px rgba(0,0,0,0.1)', fontSize: 12.5 }}>
      <div style={{ fontWeight: 600, marginBottom: 6, color: 'var(--foreground)' }}>{label}</div>
      {payload.map((p: any) => (
        <div key={p.name} style={{ display: 'flex', gap: 8, marginBottom: 3, alignItems: 'center' }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: p.fill, display: 'inline-block', flexShrink: 0 }} />
          <span style={{ color: 'var(--muted-foreground)', flex: 1 }}>{p.name}</span>
          <span style={{ fontWeight: 600, color: 'var(--foreground)' }}>₹{Number(p.value).toLocaleString('en-IN')}</span>
        </div>
      ))}
    </div>
  )
}

export default function ProfitLoss(_props: Props) {
  const [view, setView] = useState<'summary' | 'detailed'>('summary')
  const accounts = accountingService.listAccounts()
  const transactions = accountingService.listTransactions()

  const incomeAccounts = accounts.filter(a => a.type === 'income')
  const cogsAccounts = accounts.filter(a => a.group === 'cogs')
  const opexAccounts = accounts.filter(a => a.group === 'operating_expense')
  const taxAccounts = accounts.filter(a => a.group === 'tax_expense')

  const revenue = roundMoney(incomeAccounts.reduce((s, a) => s + a.balance, 0))
  const cogs = roundMoney(cogsAccounts.reduce((s, a) => s + a.balance, 0))
  const grossProfit = roundMoney(revenue - cogs)
  const opex = roundMoney(opexAccounts.reduce((s, a) => s + a.balance, 0))
  const taxExp = roundMoney(taxAccounts.reduce((s, a) => s + a.balance, 0))
  const netBeforeTax = roundMoney(grossProfit - opex)
  const netProfit = roundMoney(netBeforeTax - taxExp)

  const pctOfRev = (value: number) => (revenue > 0 ? ((value / revenue) * 100).toFixed(1) : '0.0')
  const grossMarginPct = pctOfRev(grossProfit)
  const netMarginPct = pctOfRev(netProfit)

  const chartData = useMemo(() => {
    const accountTypeByName = new Map(accounts.map(a => [a.name, a]))
    const byMonth = new Map<string, { label: string; revenue: number; cogs: number; opex: number; tax: number }>()

    for (const tx of transactions) {
      const dt = parseBusinessDate(tx.date)
      if (dt.getTime() === 0) continue
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`
      const label = dt.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' })
      const bucket = byMonth.get(key) ?? { label, revenue: 0, cogs: 0, opex: 0, tax: 0 }

      for (const line of tx.entries) {
        const acct = accountTypeByName.get(line.account)
        if (!acct) continue
        if (acct.type === 'income') bucket.revenue += line.credit - line.debit
        else if (acct.group === 'cogs') bucket.cogs += line.debit - line.credit
        else if (acct.group === 'operating_expense') bucket.opex += line.debit - line.credit
        else if (acct.group === 'tax_expense') bucket.tax += line.debit - line.credit
      }
      byMonth.set(key, bucket)
    }

    return [...byMonth.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([, b]) => ({
        month: b.label,
        Revenue: roundMoney(b.revenue),
        'Gross Profit': roundMoney(b.revenue - b.cogs),
        'Net Profit': roundMoney(b.revenue - b.cogs - b.opex - b.tax),
      }))
  }, [accounts, transactions])

  const now = new Date()
  const fyStart = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1
  const fyLabel = `FY ${fyStart}–${String((fyStart + 1) % 100).padStart(2, '0')}`

  const visibleOpex = opexAccounts.filter(a => Math.abs(a.balance) > 0.009)
  const visibleIncome = incomeAccounts.filter(a => Math.abs(a.balance) > 0.009)
  const visibleCogs = cogsAccounts.filter(a => Math.abs(a.balance) > 0.009)
  const visibleTax = taxAccounts.filter(a => Math.abs(a.balance) > 0.009)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* KPI row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12 }}>
        {[
          { label: 'Total Revenue', value: fmtLakhs(revenue), sub: fyLabel, color: 'var(--accent)', icon: '' },
          { label: 'Cost of Goods', value: fmtLakhs(cogs), sub: `${pctOfRev(cogs)}% of revenue`, color: 'var(--warning)', icon: '' },
          { label: 'Gross Profit', value: fmtLakhs(grossProfit), sub: `${grossMarginPct}% margin`, color: '#0F2A44', icon: '' },
          { label: 'Operating Exp.', value: fmtLakhs(opex), sub: `${pctOfRev(opex)}% of revenue`, color: 'var(--danger)', icon: '' },
          { label: 'Net Profit', value: fmtLakhs(netProfit), sub: `${netMarginPct}% net margin`, color: netProfit >= 0 ? 'var(--success)' : 'var(--danger)', icon: '' },
        ].map(k => (
          <div key={k.label} style={{ background: '#FFFFFF', borderRadius: 10, border: '1px solid var(--border)', padding: '16px', boxShadow: '0 1px 4px rgba(0,0,0,0.04)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 500 }}>{k.label}</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: k.color, marginTop: 4 }}>{k.value}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted-foreground)', marginTop: 3 }}>{k.sub}</div>
              </div>
              <div style={{ fontSize: 22, opacity: 0.7 }}>{k.icon}</div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: 16 }}>
        {/* Chart */}
        <div style={{ background: '#FFFFFF', borderRadius: 10, border: '1px solid var(--border)', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--foreground)' }}>Monthly Performance</div>
              <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 2 }}>Revenue vs Profit from posted journal entries ({fyLabel})</div>
            </div>
            <div style={{ display: 'flex', gap: 4, background: 'var(--muted)', borderRadius: 6, padding: 3 }}>
              {(['summary', 'detailed'] as const).map(v => (
                <button key={v} onClick={() => setView(v)} style={{
                  padding: '5px 12px', borderRadius: 4, border: 'none', cursor: 'pointer',
                  fontSize: 12, fontFamily: 'inherit',
                  background: view === v ? '#FFFFFF' : 'transparent',
                  color: view === v ? 'var(--foreground)' : 'var(--muted-foreground)',
                  boxShadow: view === v ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                  textTransform: 'capitalize',
                }}>{v}</button>
              ))}
            </div>
          </div>
          {chartData.length === 0 ? (
            <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted-foreground)', fontSize: 13 }}>
              No posted income or expense transactions yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={chartData} barGap={4} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={fmtAxis} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={56} />
                <Tooltip content={<CustomTooltip />} />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 12 }} formatter={v => <span style={{ color: 'var(--muted-foreground)', fontSize: 12 }}>{v}</span>} />
                <Bar dataKey="Revenue" fill="#1D5FA7" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Gross Profit" fill="#0F2A44" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Net Profit" fill="#1D5FA7" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* P&L Statement */}
        <div style={{ background: '#FFFFFF', borderRadius: 10, border: '1px solid var(--border)', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', overflow: 'hidden' }}>
          <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', background: 'var(--primary)' }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#FFFFFF' }}>Profit & Loss Statement</div>
            <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.72)', marginTop: 1 }}>Cumulative · {fyLabel} ({view})</div>
          </div>
          <div style={{ padding: '4px 0' }}>
            <PLRow label="Total Revenue" amount={revenue} bold />
            {view === 'detailed' && visibleIncome.map(a => (
              <PLRow key={a.id} label={a.name} amount={a.balance} sub small />
            ))}
            <PLRow label="Less: Cost of Goods Sold" amount={-cogs} sub />
            {view === 'detailed' && visibleCogs.map(a => (
              <PLRow key={a.id} label={a.name} amount={-a.balance} sub small />
            ))}
            <PLDivider />
            <PLRow label="Gross Profit" amount={grossProfit} bold highlight />
            <PLRow label="Gross Margin" amount={Number(grossMarginPct)} isPercent sub />
            <PLDivider />
            <div style={{ padding: '8px 16px 4px', fontSize: 11, fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Operating Expenses</div>
            {view === 'detailed' && (
              visibleOpex.length > 0 ? visibleOpex.map(a => (
                <PLRow key={a.id} label={a.name} amount={-a.balance} sub small />
              )) : (
                <div style={{ padding: '4px 28px 8px', fontSize: 12, color: 'var(--muted-foreground)' }}>No operating expenses posted.</div>
              )
            )}
            <PLRow label="Total Operating Expenses" amount={-opex} bold />
            <PLDivider />
            <PLRow label="Net Profit Before Tax" amount={netBeforeTax} bold highlight />
            {view === 'detailed' && visibleTax.map(a => (
              <PLRow key={a.id} label={a.name} amount={-a.balance} sub small />
            ))}
            <PLRow label="Income Tax Provision" amount={-taxExp} sub />
            <PLDivider />
            <PLRow label="Net Profit (PAT)" amount={netProfit} bold highlight accent />
            <PLRow label="Net Margin" amount={Number(netMarginPct)} isPercent sub />
          </div>
        </div>
      </div>
    </div>
  )
}

function PLRow({ label, amount, bold, sub, small, highlight, accent, isPercent }: {
  label: string; amount: number; bold?: boolean; sub?: boolean; small?: boolean;
  highlight?: boolean; accent?: boolean; isPercent?: boolean;
}) {
  const positive = amount >= 0
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: `${small ? 5 : 8}px 16px ${small ? 5 : 8}px ${sub ? 28 : 16}px`,
      background: highlight ? (accent ? '#EEF4FB' : 'var(--muted)') : 'transparent',
    }}>
      <span style={{ fontSize: small ? 12 : 13, fontWeight: bold ? 600 : 400, color: sub ? 'var(--muted-foreground)' : 'var(--foreground)' }}>{label}</span>
      <span style={{
        fontSize: small ? 12 : 13, fontWeight: bold ? 700 : 400,
        color: accent ? 'var(--accent)' : positive ? 'var(--foreground)' : 'var(--danger)',
      }}>
        {isPercent ? `${amount.toFixed(1)}%` : (positive ? '' : '−') + `₹${Math.abs(amount).toLocaleString('en-IN')}`}
      </span>
    </div>
  )
}

function PLDivider() {
  return <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
}
