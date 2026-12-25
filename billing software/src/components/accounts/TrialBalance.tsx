import { useMemo, useState } from 'react'
import { exportExcel } from '../../persistence/database'
import { TYPE_CONFIG } from '../../constants/accounts'
import { accountingService } from '../../services/accountingService'
import { roundMoney } from '../../domain/calculations'
import { getCurrentIndianFY } from './AccountsPage'

interface Props {
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
}

export default function TrialBalance({ onAction }: Props) {
  const [search, setSearch] = useState('')
  const accounts = accountingService.listAccounts()
  const fy = getCurrentIndianFY()
  const asAtDate = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })

  const filtered = useMemo(() => {
    if (!search.trim()) return accounts
    const q = search.toLowerCase()
    return accounts.filter(a => a.name.toLowerCase().includes(q) || a.code.includes(q))
  }, [accounts, search])

  const totalDebit = roundMoney(accounts.reduce((s, a) => s + a.debit, 0))
  const totalCredit = roundMoney(accounts.reduce((s, a) => s + a.credit, 0))
  const diff = roundMoney(Math.abs(totalDebit - totalCredit))
  const isBalanced = diff < 0.01

  const handleExport = async () => {
    try {
      const res = await exportExcel({
        defaultFilename: 'Trial-Balance.xlsx',
        sheetName: 'Trial Balance',
        headers: ['Code', 'Account Name', 'Type', 'Debit (₹)', 'Credit (₹)', 'Closing Balance (₹)'],
        rows: [
          ...accounts.map(r => [r.code, r.name, r.type, r.debit, r.credit, r.balance]),
          ['', 'Grand Total', '', totalDebit, totalCredit, diff],
        ],
      })
      if (!res.canceled && res.path) onAction(`Trial balance exported to Excel: ${res.path}`, 'success')
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Failed to export trial balance.', 'error')
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Balance indicator */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 16,
        background: '#FFFFFF', borderRadius: 10, border: '1px solid var(--border)',
        boxShadow: '0 1px 4px rgba(0,0,0,0.05)', padding: '16px 22px',
      }}>
        <div style={{
          width: 48, height: 48, borderRadius: '50%', flexShrink: 0,
          background: isBalanced ? '#E8EDF2' : '#E8EDF2',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22,
        }}>{isBalanced ? '✓' : '!'}</div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--foreground)' }}>
            Trial Balance — {isBalanced ? 'Balanced' : 'Out of Balance!'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 2 }}>As at {asAtDate} · {fy.label}</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 24, textAlign: 'right' }}>
          <div>
            <div style={{ fontSize: 11, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Total Debit</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--danger)', marginTop: 2 }}>₹{(totalDebit / 100000).toFixed(2)}L</div>
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Total Credit</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--success)', marginTop: 2 }}>₹{(totalCredit / 100000).toFixed(2)}L</div>
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Difference</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: isBalanced ? 'var(--success)' : 'var(--danger)', marginTop: 2 }}>
              {isBalanced ? '₹0' : `₹${diff.toLocaleString('en-IN')}`}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <ToolBtn label="Print" onClick={() => window.print()} />
          <ToolBtn label="Export" onClick={handleExport} />
        </div>
      </div>

      {/* Table */}
      <div style={{ background: '#FFFFFF', borderRadius: 10, border: '1px solid var(--border)', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', overflow: 'hidden' }}>
        <div style={{ padding: '12px 18px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 10 }}>
          <div style={{ position: 'relative', maxWidth: 260 }}>
            <span style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', fontSize: 13, color: 'var(--muted-foreground)' }}></span>
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search account..."
              style={{ height: 32, paddingLeft: 12, paddingRight: 10, width: 240, border: '1px solid var(--border)', borderRadius: 6, outline: 'none', fontSize: 12.5, fontFamily: 'inherit', background: 'var(--background)' }}
              onFocus={e => (e.currentTarget.style.borderColor = 'var(--accent)')}
              onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')}
            />
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--muted-foreground)', display: 'flex', alignItems: 'center' }}>
            {filtered.length} accounts
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--background)' }}>
                {['Code', 'Account Name', 'Type', 'Total Debit (₹)', 'Total Credit (₹)', 'Closing Balance', 'Dr / Cr'].map((h, i) => (
                  <th key={h} style={{
                    padding: '10px 16px', textAlign: i >= 3 ? 'right' : 'left',
                    fontSize: 11.5, fontWeight: 600, color: 'var(--muted-foreground)',
                    letterSpacing: '0.03em', textTransform: 'uppercase',
                    borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap',
                  }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: 32, textAlign: 'center', color: 'var(--muted-foreground)', fontSize: 13 }}>
                    No accounts match "{search}".
                  </td>
                </tr>
              ) : filtered.map(a => {
                const cfg = TYPE_CONFIG[a.type]
                const isDr = a.type === 'asset' || a.type === 'expense'
                return (
                  <tr key={a.id}
                    style={{ borderBottom: '1px solid var(--border)' }}
                    onMouseEnter={e => (e.currentTarget.style.background = '#F1F5F9')}
                    onMouseLeave={e => (e.currentTarget.style.background = '#FFFFFF')}
                  >
                    <td style={{ padding: '10px 16px', fontSize: 12, color: 'var(--muted-foreground)', fontFamily: 'monospace' }}>{a.code}</td>
                    <td style={{ padding: '10px 16px', fontSize: 13, fontWeight: 500, color: 'var(--foreground)' }}>{a.name}</td>
                    <td style={{ padding: '10px 16px' }}>
                      <span style={{ padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: cfg.bg, color: cfg.color }}>{cfg.label}</span>
                    </td>
                    <td style={{ padding: '10px 16px', textAlign: 'right', fontSize: 13, color: a.debit > 0 ? 'var(--danger)' : 'var(--muted-foreground)' }}>
                      {a.debit > 0 ? a.debit.toLocaleString('en-IN') : '—'}
                    </td>
                    <td style={{ padding: '10px 16px', textAlign: 'right', fontSize: 13, color: a.credit > 0 ? 'var(--success)' : 'var(--muted-foreground)' }}>
                      {a.credit > 0 ? a.credit.toLocaleString('en-IN') : '—'}
                    </td>
                    <td style={{ padding: '10px 16px', textAlign: 'right', fontSize: 13, fontWeight: 700, color: 'var(--foreground)' }}>
                      {Math.abs(a.balance).toLocaleString('en-IN')}
                    </td>
                    <td style={{ padding: '10px 16px', textAlign: 'right' }}>
                      <span style={{
                        padding: '2px 8px', borderRadius: 4, fontSize: 11.5, fontWeight: 700,
                        background: isDr ? '#E8EDF2' : '#E8EDF2',
                        color: isDr ? '#0F2A44' : '#0F2A44',
                      }}>{isDr ? 'Dr' : 'Cr'}</span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr style={{ background: 'var(--background)', borderTop: '2px solid var(--border)' }}>
                <td colSpan={3} style={{ padding: '12px 16px', fontSize: 13, fontWeight: 700, color: 'var(--foreground)' }}>Grand Total</td>
                <td style={{ padding: '12px 16px', textAlign: 'right', fontSize: 14, fontWeight: 800, color: 'var(--danger)' }}>
                  {totalDebit.toLocaleString('en-IN')}
                </td>
                <td style={{ padding: '12px 16px', textAlign: 'right', fontSize: 14, fontWeight: 800, color: 'var(--success)' }}>
                  {totalCredit.toLocaleString('en-IN')}
                </td>
                <td colSpan={2} style={{ padding: '12px 16px', textAlign: 'right', fontSize: 13, fontWeight: 700, color: isBalanced ? 'var(--success)' : 'var(--danger)' }}>
                  {isBalanced ? '✓ Balanced' : 'Out of balance'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  )
}

function ToolBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} style={{
      height: 32, padding: '0 12px', borderRadius: 6,
      border: '1px solid var(--border)', background: '#FFFFFF',
      color: 'var(--secondary-foreground)', cursor: 'pointer',
      fontSize: 12.5, fontFamily: 'inherit', fontWeight: 500,
    }}
      onMouseEnter={e => (e.currentTarget.style.background = 'var(--muted)')}
      onMouseLeave={e => (e.currentTarget.style.background = '#FFFFFF')}
    >{label}</button>
  )
}
