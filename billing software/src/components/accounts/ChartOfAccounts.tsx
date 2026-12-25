import { useState, useMemo } from 'react'
import { GROUP_LABELS, TYPE_CONFIG } from '../../constants/accounts'
import type { AccountType, Account } from '../../types/accounts'
import { accountingService } from '../../services/accountingService'

interface Props {
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
  onViewLedger?: (accountName: string) => void
}

const TYPE_ORDER: AccountType[] = ['asset', 'liability', 'equity', 'income', 'expense']
const GRID_COLS = '90px minmax(200px, 1fr) 110px 130px 130px 140px 96px'

export default function ChartOfAccounts({ onAction, onViewLedger }: Props) {
  const accounts = accountingService.listAccounts()
  const [search, setSearch] = useState('')
  const [filterType, setFilterType] = useState<AccountType | 'all'>('all')
  const [hoveredRow, setHoveredRow] = useState<string | null>(null)
  const [collapsedTypes, setCollapsedTypes] = useState<Set<AccountType>>(new Set())

  const filtered = useMemo(() => {
    let list = accounts
    if (filterType !== 'all') list = list.filter(a => a.type === filterType)
    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter(a => a.name.toLowerCase().includes(q) || a.code.includes(q))
    }
    return list
  }, [accounts, search, filterType])

  const grouped = useMemo(() => {
    const map = new Map<AccountType, Account[]>()
    for (const type of TYPE_ORDER) {
      const items = filtered.filter(a => a.type === type)
      if (items.length) map.set(type, items)
    }
    return map
  }, [filtered])

  const toggleType = (type: AccountType) => {
    setCollapsedTypes(prev => {
      const next = new Set(prev)
      if (next.has(type)) next.delete(type)
      else next.add(type)
      return next
    })
  }

  const totals = useMemo(() => {
    const t: Record<string, number> = {}
    for (const type of TYPE_ORDER) {
      t[type] = accounts.filter(a => a.type === type).reduce((s, a) => s + Math.abs(a.balance), 0)
    }
    return t
  }, [accounts])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Summary cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12 }}>
        {TYPE_ORDER.map(type => {
          const cfg = TYPE_CONFIG[type]
          const count = accounts.filter(a => a.type === type).length
          return (
            <button
              key={type}
              type="button"
              onClick={() => setFilterType(filterType === type ? 'all' : type)}
              style={{
                background: filterType === type ? cfg.bg : '#FFFFFF',
                border: filterType === type ? `2px solid ${cfg.color}` : '1px solid var(--border)',
                borderRadius: 10, padding: '14px 16px', cursor: 'pointer',
                boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                transition: 'all 0.15s', textAlign: 'left', fontFamily: 'inherit',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ fontSize: 11.5, color: cfg.color, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{cfg.label}</div>
                  <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--foreground)', marginTop: 4 }}>
                    ₹{(totals[type] / 100000).toFixed(1)}L
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 2 }}>{count} accounts</div>
                </div>
                <span style={{ padding: '3px 8px', borderRadius: 20, fontSize: 11.5, fontWeight: 600, background: cfg.bg, color: cfg.color }}>{cfg.label[0]}</span>
              </div>
            </button>
          )
        })}
      </div>

      {/* Table */}
      <div style={{ background: '#FFFFFF', borderRadius: 10, border: '1px solid var(--border)', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', overflow: 'hidden' }}>
        {/* Toolbar */}
        <div style={{
          padding: '12px 18px', borderBottom: '1px solid var(--border)',
          display: 'flex', gap: 10, alignItems: 'center',
        }}>
          <div style={{ position: 'relative', flex: 1, maxWidth: 280 }}>
            <span style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', fontSize: 13, color: 'var(--muted-foreground)' }}></span>
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search account name or code..."
              style={{ ...inpSt, paddingLeft: 12, width: '100%', boxSizing: 'border-box' }}
              onFocus={e => (e.currentTarget.style.borderColor = 'var(--accent)')}
              onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')}
            />
          </div>
          <select value={filterType} onChange={e => setFilterType(e.target.value as AccountType | 'all')} style={selSt}>
            <option value="all">All Types</option>
            {TYPE_ORDER.map(t => <option key={t} value={t}>{TYPE_CONFIG[t].label}</option>)}
          </select>
          <div style={{ flex: 1 }} />
          <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
            {filtered.length} of {accounts.length} accounts
          </span>
        </div>

        {/* Column headers at TOP */}
        <div style={{
          padding: '10px 18px', background: 'var(--background)',
          borderBottom: '2px solid var(--border)',
          display: 'grid', gridTemplateColumns: GRID_COLS,
          fontSize: 11.5, fontWeight: 600, color: 'var(--muted-foreground)',
          textTransform: 'uppercase', letterSpacing: '0.04em',
        }}>
          <span style={{ paddingLeft: 16 }}>Code</span>
          <span style={{ paddingLeft: 12 }}>Account Name</span>
          <span style={{ paddingLeft: 12 }}>Type</span>
          <span style={{ textAlign: 'right', paddingRight: 12 }}>Total Debit</span>
          <span style={{ textAlign: 'right', paddingRight: 12 }}>Total Credit</span>
          <span style={{ textAlign: 'right', paddingRight: 12 }}>Balance</span>
          <span style={{ paddingLeft: 12 }}>Ledger</span>
        </div>

        {/* Account groups */}
        <div>
          {grouped.size === 0 ? (
            <div style={{ padding: 36, textAlign: 'center', color: 'var(--muted-foreground)', fontSize: 13 }}>
              No accounts match your filter.
            </div>
          ) : Array.from(grouped.entries()).map(([type, typeAccounts]) => {
            const cfg = TYPE_CONFIG[type]
            const isCollapsed = collapsedTypes.has(type)
            const groupTotal = typeAccounts.reduce((s, a) => s + Math.abs(a.balance), 0)

            const byGroup = typeAccounts.reduce<Record<string, Account[]>>((acc, a) => {
              if (!acc[a.group]) acc[a.group] = []
              acc[a.group].push(a)
              return acc
            }, {})

            return (
              <div key={type}>
                {/* Type header */}
                <div
                  onClick={() => toggleType(type)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: '10px 18px', background: cfg.bg,
                    borderTop: '1px solid var(--border)',
                    cursor: 'pointer', userSelect: 'none',
                  }}
                >
                  <span style={{ fontSize: 11, color: cfg.color, transition: 'transform 0.15s', display: 'inline-block', transform: isCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)' }}>▼</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: cfg.color, flex: 1 }}>{cfg.label}</span>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: cfg.color }}>₹{groupTotal.toLocaleString('en-IN')}</span>
                  <span style={{ fontSize: 11.5, color: cfg.color, opacity: 0.7 }}>{typeAccounts.length} accounts</span>
                </div>

                {!isCollapsed && Object.entries(byGroup).map(([group, items]) => (
                  <div key={group}>
                    <div style={{ padding: '7px 18px 5px 34px', fontSize: 11, fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.05em', background: '#F6F8FA', borderBottom: '1px solid var(--border)' }}>
                      {GROUP_LABELS[group as keyof typeof GROUP_LABELS] ?? group}
                    </div>
                    {items.map(acc => {
                      const isHov = hoveredRow === acc.id
                      return (
                        <div
                          key={acc.id}
                          onMouseEnter={() => setHoveredRow(acc.id)}
                          onMouseLeave={() => setHoveredRow(null)}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: GRID_COLS,
                            gap: 0,
                            background: isHov ? '#F1F5F9' : '#FFFFFF',
                            borderBottom: '1px solid var(--border)',
                            transition: 'background 0.1s',
                            padding: '0 18px',
                            alignItems: 'center',
                          }}
                        >
                          <div style={{ padding: '10px 0 10px 16px', fontSize: 12.5, color: 'var(--muted-foreground)', fontFamily: 'monospace' }}>{acc.code}</div>
                          <div style={{ padding: '10px 12px' }}>
                            <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--foreground)' }}>{acc.name}</div>
                            {acc.description && <div style={{ fontSize: 11.5, color: 'var(--muted-foreground)', marginTop: 1 }}>{acc.description}</div>}
                          </div>
                          <div style={{ padding: '10px 12px', display: 'flex', alignItems: 'center' }}>
                            <span style={{ padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: cfg.bg, color: cfg.color, whiteSpace: 'nowrap' }}>{cfg.label}</span>
                          </div>
                          <div style={{ padding: '10px 12px', textAlign: 'right', fontSize: 13, color: 'var(--foreground)' }}>
                            {acc.debit > 0 ? `₹${acc.debit.toLocaleString('en-IN')}` : '—'}
                          </div>
                          <div style={{ padding: '10px 12px', textAlign: 'right', fontSize: 13, color: 'var(--foreground)' }}>
                            {acc.credit > 0 ? `₹${acc.credit.toLocaleString('en-IN')}` : '—'}
                          </div>
                          <div style={{ padding: '10px 12px', textAlign: 'right', fontSize: 13, fontWeight: 700, color: acc.balance >= 0 ? 'var(--foreground)' : 'var(--danger)' }}>
                            ₹{Math.abs(acc.balance).toLocaleString('en-IN')}
                            <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--muted-foreground)', marginLeft: 3 }}>
                              {type === 'asset' || type === 'expense' ? 'Dr' : 'Cr'}
                            </span>
                          </div>
                          <div style={{ padding: '10px 12px', display: 'flex', alignItems: 'center' }}>
                            <SmBtn
                              label="Ledger"
                              onClick={() => {
                                if (onViewLedger) onViewLedger(acc.name)
                                else onAction(`Open the Journal tab to inspect entries for ${acc.name}`, 'info')
                              }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function SmBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} style={{
      padding: '3px 9px', borderRadius: 5, border: '1px solid var(--border)',
      background: 'transparent', color: 'var(--secondary-foreground)',
      cursor: 'pointer', fontSize: 11.5, fontFamily: 'inherit', whiteSpace: 'nowrap',
    }}
      onMouseEnter={e => (e.currentTarget.style.background = 'var(--muted)')}
      onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
    >{label}</button>
  )
}

const inpSt: React.CSSProperties = {
  height: 34, padding: '0 10px',
  border: '1px solid var(--border)', borderRadius: 6,
  outline: 'none', fontSize: 12.5, color: 'var(--foreground)',
  background: 'var(--background)', fontFamily: 'inherit',
}
const selSt: React.CSSProperties = {
  height: 34, padding: '0 8px',
  border: '1px solid var(--border)', borderRadius: 6,
  outline: 'none', fontSize: 12.5, color: 'var(--foreground)',
  background: 'var(--background)', fontFamily: 'inherit', cursor: 'pointer',
}
