import { useMemo, useState } from 'react'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts'
import { parseBusinessDate } from '../services/reportService'
import { localDateISO } from '../shared/validation'
import { roundMoney } from '../domain/calculations'
import type { Invoice } from '../types/billing'
import type { PurchaseOrder } from '../types/purchases'

interface ChartRow {
  period: string
  sales: number
  purchases: number
  profit: number
}

const fmt = (v: number) => `₹${(v / 1000).toFixed(0)}K`

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null
  return (
    <div
      style={{
        background: '#FFFFFF',
        border: '1px solid var(--border-strong)',
        borderRadius: 8,
        padding: '10px 14px',
        boxShadow: 'var(--shadow-md)',
        fontSize: 12.5,
      }}
    >
      <div style={{ fontWeight: 700, marginBottom: 6, color: 'var(--primary)' }}>{label}</div>
      {payload.map((p: any) => (
        <div key={p.name} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: p.color, display: 'inline-block' }} />
          <span style={{ color: 'var(--muted-foreground)', flex: 1 }}>{p.name}:</span>
          <span className="tabular-nums" style={{ fontWeight: 600, color: 'var(--foreground)' }}>
            ₹{Number(p.value || 0).toLocaleString('en-IN')}
          </span>
        </div>
      ))}
    </div>
  )
}

export default function SalesChart({
  invoices = [],
  purchases = [],
}: {
  invoices?: Invoice[]
  purchases?: PurchaseOrder[]
}) {
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('monthly')

  const { monthlyData, weeklyData } = useMemo(() => {
    const now = new Date()
    const thisMonth = now.getMonth()
    const thisYear = now.getFullYear()

    const salesByDate = new Map<string, { label: string; sales: number }>()
    for (const inv of invoices) {
      if (inv.status === 'cancelled' || inv.status === 'draft') continue
      const dt = parseBusinessDate(inv.date)
      if (dt.getMonth() !== thisMonth || dt.getFullYear() !== thisYear) continue
      const key = localDateISO(dt)
      const prev = salesByDate.get(key)
      salesByDate.set(key, {
        label: prev?.label ?? inv.date,
        sales: roundMoney((prev?.sales ?? 0) + inv.total),
      })
    }

    const purchasesByDate = new Map<string, number>()
    for (const po of purchases) {
      if (po.lifecycle !== 'CONFIRMED') continue
      const dt = parseBusinessDate(po.date)
      if (dt.getMonth() !== thisMonth || dt.getFullYear() !== thisYear) continue
      const key = localDateISO(dt)
      purchasesByDate.set(key, roundMoney((purchasesByDate.get(key) ?? 0) + po.total))
    }

    const allKeys = [...new Set([...salesByDate.keys(), ...purchasesByDate.keys()])].sort()
    if (allKeys.length > 0) {
      const rows: ChartRow[] = allKeys.map(key => {
        const sales = roundMoney(salesByDate.get(key)?.sales ?? 0)
        const purchase = roundMoney(purchasesByDate.get(key) ?? 0)
        return {
          period: salesByDate.get(key)?.label ?? key,
          sales,
          purchases: purchase,
          profit: roundMoney(sales - purchase),
        }
      })
      return { monthlyData: rows, weeklyData: rows.slice(-7) }
    }

    const monthLabels: string[] = []
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(thisYear, thisMonth - i, 1)
      monthLabels.push(dt.toLocaleDateString('en-US', { month: 'short' }))
    }
    return {
      monthlyData: monthLabels.map(m => ({ period: m, sales: 0, purchases: 0, profit: 0 })),
      weeklyData: ['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6', 'Day 7'].map(d => ({ period: d, sales: 0, purchases: 0, profit: 0 })),
    }
  }, [invoices, purchases])

  const data = period === 'monthly' ? monthlyData : weeklyData

  return (
    <div className="ui-card" style={{ padding: '20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--primary)' }}>Sales Overview</div>
          <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 2 }}>
            Sales vs. confirmed purchases ({period === 'monthly' ? 'This month' : 'Last 7 active days'})
          </div>
        </div>
        <div style={{ display: 'flex', gap: 2, background: 'var(--surface-subtle)', border: '1px solid var(--border)', borderRadius: 6, padding: 3 }}>
          {(['weekly', 'monthly'] as const).map(p => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              style={{
                padding: '5px 14px',
                borderRadius: 4,
                border: 'none',
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: period === p ? 600 : 500,
                fontFamily: 'inherit',
                background: period === p ? 'var(--primary)' : 'transparent',
                color: period === p ? '#FFFFFF' : 'var(--muted-foreground)',
                transition: 'all 0.14s ease',
              }}
            >
              {p.charAt(0).toUpperCase() + p.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <ResponsiveContainer width="100%" height={220}>
        <AreaChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#1D5FA7" stopOpacity={0.18} />
              <stop offset="95%" stopColor="#1D5FA7" stopOpacity={0.01} />
            </linearGradient>
            <linearGradient id="colorPurchases" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#94A3B8" stopOpacity={0.16} />
              <stop offset="95%" stopColor="#94A3B8" stopOpacity={0.01} />
            </linearGradient>
            <linearGradient id="colorProfit" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#0F2A44" stopOpacity={0.14} />
              <stop offset="95%" stopColor="#0F2A44" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis dataKey="period" tick={{ fontSize: 11.5, fill: '#64748B' }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={fmt} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={52} />
          <Tooltip content={<CustomTooltip />} />
          <Legend
            wrapperStyle={{ fontSize: 12, paddingTop: 12 }}
            formatter={v => <span style={{ color: 'var(--secondary-foreground)', fontSize: 12 }}>{v}</span>}
          />
          <Area type="monotone" dataKey="sales" name="Sales" stroke="#1D5FA7" strokeWidth={2} fill="url(#colorSales)" dot={false} />
          <Area type="monotone" dataKey="purchases" name="Purchases" stroke="#64748B" strokeWidth={1.75} strokeDasharray="4 3" fill="url(#colorPurchases)" dot={false} />
          <Area type="monotone" dataKey="profit" name="Net (Sales - Purchases)" stroke="#0F2A44" strokeWidth={2} fill="url(#colorProfit)" dot={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
