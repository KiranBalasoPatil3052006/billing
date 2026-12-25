import { useState } from 'react'
import { exportExcel } from '../../persistence/database'
import { accountingService } from '../../services/accountingService'
import ChartOfAccounts from './ChartOfAccounts'
import ProfitLoss from './ProfitLoss'
import TrialBalance from './TrialBalance'
import JournalLedger from './JournalLedger'
import BalanceSheet from './BalanceSheet'

type AccountTab = 'coa' | 'pl' | 'balance_sheet' | 'trial' | 'journal'

const TABS: { id: AccountTab; label: string; icon: string }[] = [
  { id: 'coa', label: 'Chart of Accounts', icon: '' },
  { id: 'pl', label: 'Profit & Loss', icon: '' },
  { id: 'balance_sheet', label: 'Balance Sheet', icon: '' },
  { id: 'trial', label: 'Trial Balance', icon: '' },
  { id: 'journal', label: 'Journal', icon: '' },
]

export function getCurrentIndianFY() {
  const now = new Date()
  const fyStart = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1
  const fyEndShort = String((fyStart + 1) % 100).padStart(2, '0')
  return {
    label: `FY ${fyStart}–${fyEndShort}`,
    rangeText: `April ${fyStart} to March ${fyStart + 1}`,
  }
}

interface Props {
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
  onDataChanged?: () => void
}

export default function AccountsPage({ onAction, onDataChanged }: Props) {
  const [tab, setTab] = useState<AccountTab>('coa')
  const [refreshKey, setRefreshKey] = useState(0)
  const [journalInitialSearch, setJournalInitialSearch] = useState('')
  const fy = getCurrentIndianFY()

  const handleExport = async () => {
    try {
      const accounts = accountingService.listAccounts()
      const res = await exportExcel({
        defaultFilename: `Accounts-Ledger-${fy.label.replace(/[^a-zA-Z0-9-]/g, '')}.xlsx`,
        sheetName: 'Accounts',
        headers: ['Account Code', 'Account Name', 'Type', 'Debit (₹)', 'Credit (₹)', 'Net Balance (₹)'],
        rows: accounts.map(a => [a.code, a.name, a.type, a.debit, a.credit, a.balance]),
      })
      if (!res.canceled && res.path) onAction(`Accounts report exported to Excel: ${res.path}`, 'success')
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Failed to export accounts report.', 'error')
    }
  }

  const handleJournalSaved = () => {
    setRefreshKey(k => k + 1)
    onDataChanged?.()
  }

  const handleOpenLedger = (accountName: string) => {
    setJournalInitialSearch(accountName)
    setTab('journal')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0, maxWidth: 1400 }}>
      {/* Sub-navigation */}
      <div style={{
        background: '#FFFFFF', borderRadius: 10, border: '1px solid var(--border)',
        boxShadow: '0 1px 4px rgba(0,0,0,0.05)', marginBottom: 16, overflow: 'hidden',
      }}>
        {/* Header */}
        <div style={{
          padding: '14px 22px', borderBottom: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--foreground)' }}>Accounts & Ledger</div>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 1 }}>{fy.label} · {fy.rangeText}</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <ToolBtn label="Print" onClick={() => window.print()} />
            <ToolBtn label="Export Excel" onClick={handleExport} />
          </div>
        </div>

        {/* Tab strip */}
        <div style={{ display: 'flex', padding: '0 6px' }}>
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => {
                if (t.id !== 'journal') setJournalInitialSearch('')
                setTab(t.id)
              }}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '12px 16px', border: 'none', background: 'transparent',
                cursor: 'pointer', fontSize: 13, fontFamily: 'inherit',
                fontWeight: tab === t.id ? 600 : 400,
                color: tab === t.id ? 'var(--accent)' : 'var(--muted-foreground)',
                borderBottom: tab === t.id ? '2px solid var(--accent)' : '2px solid transparent',
                transition: 'color 0.1s', whiteSpace: 'nowrap',
              }}
            >
              <span style={{ fontSize: 14 }}>{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {tab === 'coa' && <ChartOfAccounts key={refreshKey} onAction={onAction} onViewLedger={handleOpenLedger} />}
      {tab === 'pl' && <ProfitLoss key={refreshKey} onAction={onAction} />}
      {tab === 'balance_sheet' && <BalanceSheet key={refreshKey} onAction={onAction} />}
      {tab === 'trial' && <TrialBalance key={refreshKey} onAction={onAction} />}
      {tab === 'journal' && (
        <JournalLedger
          key={`j-${refreshKey}`}
          initialSearch={journalInitialSearch}
          onAction={onAction}
          onDataChanged={handleJournalSaved}
        />
      )}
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
