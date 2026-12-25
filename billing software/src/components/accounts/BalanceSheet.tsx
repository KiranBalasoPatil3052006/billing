import type { Account } from '../../types/accounts'
import { accountingService } from '../../services/accountingService'
import { roundMoney } from '../../domain/calculations'

interface Props {
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
}

export default function BalanceSheet(_props: Props) {
  const accounts = accountingService.listAccounts()
  const assets = accounts.filter(a => a.type === 'asset')
  const liabilities = accounts.filter(a => a.type === 'liability')
  const equity = accounts.filter(a => a.type === 'equity')
  const income = roundMoney(accounts.filter(a => a.type === 'income').reduce((s, a) => s + a.balance, 0))
  const expenses = roundMoney(accounts.filter(a => a.type === 'expense').reduce((s, a) => s + a.balance, 0))
  const currentPeriodProfit = roundMoney(income - expenses)

  const totalAssets = roundMoney(assets.reduce((s, a) => s + a.balance, 0))
  const totalLiabilities = roundMoney(liabilities.reduce((s, a) => s + a.balance, 0))
  const postedEquity = roundMoney(equity.reduce((s, a) => s + a.balance, 0))
  const totalEquity = roundMoney(postedEquity + currentPeriodProfit)
  const totalLiabilitiesEquity = roundMoney(totalLiabilities + totalEquity)

  const currentAssets = assets.filter(a => ['current_asset', 'cash', 'bank'].includes(a.group))
  const fixedAssets = assets.filter(a => a.group === 'fixed_asset')
  const currentLiabilities = liabilities.filter(a => a.group === 'current_liability')
  const longTermLiabilities = liabilities.filter(a => a.group === 'long_term_liability')

  const totalCurrentAssets = roundMoney(currentAssets.reduce((s, a) => s + a.balance, 0))
  const totalFixedAssets = roundMoney(fixedAssets.reduce((s, a) => s + a.balance, 0))
  const totalCurrentLiab = roundMoney(currentLiabilities.reduce((s, a) => s + a.balance, 0))
  const totalLongTermLiab = roundMoney(longTermLiabilities.reduce((s, a) => s + a.balance, 0))

  const hasCurrentRatio = totalCurrentLiab > 0
  const currentRatioValue = hasCurrentRatio ? totalCurrentAssets / totalCurrentLiab : null
  const currentRatioLabel = currentRatioValue !== null ? currentRatioValue.toFixed(2) : '—'
  const diff = roundMoney(totalAssets - totalLiabilitiesEquity)
  const isBalanced = Math.abs(diff) < 0.01

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Ratios */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
        {[
          { label: 'Total Assets', value: `₹${(totalAssets / 100000).toFixed(2)}L`, color: '#1D5FA7', icon: '' },
          { label: 'Total Liabilities', value: `₹${(totalLiabilities / 100000).toFixed(2)}L`, color: 'var(--danger)', icon: '' },
          { label: "Owner's Equity", value: `₹${(totalEquity / 100000).toFixed(2)}L`, color: '#0F2A44', icon: '' },
          {
            label: 'Current Ratio',
            value: currentRatioLabel,
            color: currentRatioValue === null ? 'var(--muted-foreground)' : currentRatioValue >= 2 ? 'var(--success)' : 'var(--warning)',
            icon: '',
          },
        ].map(k => (
          <div key={k.label} style={{ background: '#FFFFFF', borderRadius: 10, border: '1px solid var(--border)', padding: '16px', boxShadow: '0 1px 4px rgba(0,0,0,0.04)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 500 }}>{k.label}</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: k.color, marginTop: 4 }}>{k.value}</div>
              </div>
              <div style={{ fontSize: 22, opacity: 0.7 }}>{k.icon}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Balance sheet columns */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        {/* Left: Assets */}
        <div style={{ background: '#FFFFFF', borderRadius: 10, border: '1px solid var(--border)', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', overflow: 'hidden' }}>
          <div style={{ padding: '14px 20px', background: '#EEF4FB', borderBottom: '1px solid #BDD4EE' }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#1D5FA7' }}>Assets</div>
            <div style={{ fontSize: 11.5, color: '#1D5FA7', marginTop: 1 }}>Total: ₹{totalAssets.toLocaleString('en-IN')}</div>
          </div>

          <BSSection title="Current Assets" total={totalCurrentAssets}>
            {currentAssets.map(a => <BSRow key={a.id} account={a} />)}
          </BSSection>

          <BSSection title="Fixed Assets" total={totalFixedAssets}>
            {fixedAssets.map(a => <BSRow key={a.id} account={a} />)}
          </BSSection>

          <div style={{ padding: '12px 20px', background: '#EEF4FB', borderTop: '2px solid #BDD4EE', display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: '#1D5FA7' }}>Total Assets</span>
            <span style={{ fontSize: 15, fontWeight: 800, color: '#1D5FA7' }}>₹{totalAssets.toLocaleString('en-IN')}</span>
          </div>
        </div>

        {/* Right: Liabilities + Equity */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Liabilities */}
          <div style={{ background: '#FFFFFF', borderRadius: 10, border: '1px solid var(--border)', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', overflow: 'hidden' }}>
            <div style={{ padding: '14px 20px', background: '#F1F5F9', borderBottom: '1px solid #CBD5E1' }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#0F2A44' }}>Liabilities</div>
              <div style={{ fontSize: 11.5, color: '#0F2A44', marginTop: 1 }}>Total: ₹{totalLiabilities.toLocaleString('en-IN')}</div>
            </div>

            <BSSection title="Current Liabilities" total={totalCurrentLiab}>
              {currentLiabilities.map(a => <BSRow key={a.id} account={a} />)}
            </BSSection>

            <BSSection title="Long-term Liabilities" total={totalLongTermLiab}>
              {longTermLiabilities.map(a => <BSRow key={a.id} account={a} />)}
            </BSSection>

            <div style={{ padding: '10px 20px', background: '#F1F5F9', borderTop: '2px solid #CBD5E1', display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#0F2A44' }}>Total Liabilities</span>
              <span style={{ fontSize: 14, fontWeight: 800, color: '#0F2A44' }}>₹{totalLiabilities.toLocaleString('en-IN')}</span>
            </div>
          </div>

          {/* Equity */}
          <div style={{ background: '#FFFFFF', borderRadius: 10, border: '1px solid var(--border)', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', overflow: 'hidden' }}>
            <div style={{ padding: '14px 20px', background: '#F1F5F9', borderBottom: '1px solid #CBD5E1' }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#0F2A44' }}>Owner's Equity</div>
              <div style={{ fontSize: 11.5, color: '#1D5FA7', marginTop: 1 }}>Total: ₹{totalEquity.toLocaleString('en-IN')}</div>
            </div>
            <div>
              {equity.map(a => <BSRow key={a.id} account={a} />)}
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 20px 9px 28px', borderBottom: '1px solid var(--border)', background: '#F6F8FA' }}>
                <div>
                  <div style={{ fontSize: 13, color: 'var(--foreground)', fontWeight: 500 }}>Net Profit / (Loss) — Current Period</div>
                  <div style={{ fontSize: 11, color: 'var(--muted-foreground)', marginTop: 1 }}>Unclosed Income minus Expenses</div>
                </div>
                <span style={{ fontSize: 13, fontWeight: 600, color: currentPeriodProfit >= 0 ? '#0F2A44' : 'var(--danger)', whiteSpace: 'nowrap' }}>
                  {currentPeriodProfit < 0 ? '−' : ''}₹{Math.abs(currentPeriodProfit).toLocaleString('en-IN')}
                </span>
              </div>
            </div>
            <div style={{ padding: '10px 20px', background: '#F1F5F9', borderTop: '2px solid #CBD5E1', display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#0F2A44' }}>Total Equity</span>
              <span style={{ fontSize: 14, fontWeight: 800, color: '#0F2A44' }}>₹{totalEquity.toLocaleString('en-IN')}</span>
            </div>
          </div>

          {/* Equality check */}
          <div style={{
            background: isBalanced ? '#F1F5F9' : '#F1F5F9',
            border: `1px solid ${isBalanced ? '#CBD5E1' : '#CBD5E1'}`,
            borderRadius: 8, padding: '12px 16px',
            display: 'flex', alignItems: 'center', gap: 10,
          }}>
            <span style={{ fontSize: 16, fontWeight: 700, color: isBalanced ? 'var(--accent)' : 'var(--primary)' }}>{isBalanced ? '✓' : '!'}</span>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: isBalanced ? '#0F2A44' : '#0F2A44' }}>
                Balance Sheet {isBalanced ? 'is balanced' : `has a discrepancy of ₹${Math.abs(diff).toLocaleString('en-IN')}`}
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 1 }}>
                Assets ₹{totalAssets.toLocaleString('en-IN')} = Liabilities + Equity ₹{totalLiabilitiesEquity.toLocaleString('en-IN')}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function BSSection({ title, total, children }: { title: string; total: number; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ padding: '8px 20px 6px', fontSize: 11.5, fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.05em', background: '#F6F8FA', borderBottom: '1px solid var(--border)' }}>
        {title} — ₹{total.toLocaleString('en-IN')}
      </div>
      {children}
    </div>
  )
}

function BSRow({ account: a }: { account: Account }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 20px 9px 28px', borderBottom: '1px solid var(--border)' }}
      onMouseEnter={e => (e.currentTarget.style.background = '#F1F5F9')}
      onMouseLeave={e => (e.currentTarget.style.background = '#FFFFFF')}
    >
      <div>
        <div style={{ fontSize: 13, color: 'var(--foreground)', fontWeight: 400 }}>{a.name}</div>
        {a.description && <div style={{ fontSize: 11, color: 'var(--muted-foreground)', marginTop: 1 }}>{a.description}</div>}
      </div>
      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--foreground)', whiteSpace: 'nowrap' }}>
        ₹{a.balance.toLocaleString('en-IN')}
      </span>
    </div>
  )
}
