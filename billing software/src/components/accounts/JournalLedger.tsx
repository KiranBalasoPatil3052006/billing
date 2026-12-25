import { useEffect, useState } from 'react'
import { accountingService } from '../../services/accountingService'
import { roundMoney } from '../../domain/calculations'
import { localDateISO } from '../../shared/validation'
import { getCurrentIndianFY } from './AccountsPage'

interface Props {
  initialSearch?: string
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
  onDataChanged?: () => void
}

interface DraftLine {
  id: string
  account: string
  debit: string
  credit: string
}

const makeBlankLine = (): DraftLine => ({ id: crypto.randomUUID(), account: '', debit: '', credit: '' })

export default function JournalLedger({ initialSearch = '', onAction, onDataChanged }: Props) {
  const [expanded, setExpanded] = useState<string | null>(null)
  const [showNew, setShowNew] = useState(false)
  const [search, setSearch] = useState(initialSearch)
  const [date, setDate] = useState(localDateISO())
  const [refNo, setRefNo] = useState('')
  const [narration, setNarration] = useState('')
  const [lines, setLines] = useState<DraftLine[]>([makeBlankLine(), makeBlankLine()])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setSearch(initialSearch)
  }, [initialSearch])

  const accounts = accountingService.listAccounts()
  const journalEntries = accountingService.listTransactions()
  const fy = getCurrentIndianFY()

  const filtered = journalEntries.filter(j => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      j.narration.toLowerCase().includes(q) ||
      j.ref.toLowerCase().includes(q) ||
      j.id.toLowerCase().includes(q) ||
      j.entries.some(e => e.account.toLowerCase().includes(q))
    )
  })

  const draftDebit = roundMoney(lines.reduce((s, l) => s + (Number(l.debit) || 0), 0))
  const draftCredit = roundMoney(lines.reduce((s, l) => s + (Number(l.credit) || 0), 0))
  const draftDiff = roundMoney(Math.abs(draftDebit - draftCredit))
  const draftBalanced = draftDebit > 0 && draftDiff < 0.01

  const updateLine = (id: string, field: keyof Omit<DraftLine, 'id'>, value: string) => {
    setLines(prev => prev.map(l => {
      if (l.id !== id) return l
      if (field === 'debit' && value && Number(value) > 0) return { ...l, debit: value, credit: '' }
      if (field === 'credit' && value && Number(value) > 0) return { ...l, credit: value, debit: '' }
      return { ...l, [field]: value }
    }))
  }

  const resetForm = () => {
    setDate(localDateISO())
    setRefNo('')
    setNarration('')
    setLines([makeBlankLine(), makeBlankLine()])
  }

  const handleSaveEntry = () => {
    if (saving) return
    if (!narration.trim()) {
      onAction('Please enter a narration for the journal entry.', 'error')
      return
    }
    const parsedEntries = lines
      .map(l => ({
        account: l.account.trim(),
        debit: roundMoney(Number(l.debit) || 0),
        credit: roundMoney(Number(l.credit) || 0),
      }))
      .filter(l => l.account || l.debit > 0 || l.credit > 0)

    if (parsedEntries.length < 2) {
      onAction('Add at least two debit/credit lines.', 'error')
      return
    }
    if (parsedEntries.some(l => !l.account)) {
      onAction('Select an account for every line.', 'error')
      return
    }
    if (!draftBalanced) {
      onAction('Total debits must equal total credits and be greater than zero.', 'error')
      return
    }

    setSaving(true)
    try {
      const created = accountingService.postManualJournal({
        date: date || localDateISO(),
        ref: refNo.trim() || undefined,
        narration: narration.trim(),
        entries: parsedEntries,
      })
      resetForm()
      setShowNew(false)
      setExpanded(created.id)
      onAction(`Journal entry ${created.id} posted successfully.`, 'success')
      onDataChanged?.()
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Failed to post journal entry.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const grandDebits = roundMoney(journalEntries.reduce((s, j) => s + j.entries.reduce((es, e) => es + e.debit, 0), 0))
  const grandCredits = roundMoney(journalEntries.reduce((s, j) => s + j.entries.reduce((es, e) => es + e.credit, 0), 0))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
        {[
          { label: 'Total Entries', value: journalEntries.length.toString(), sub: 'All posted transactions', color: 'var(--primary)' },
          { label: 'Total Debits', value: `₹${grandDebits.toLocaleString('en-IN')}`, sub: 'All journal entries', color: 'var(--danger)' },
          { label: 'Total Credits', value: `₹${grandCredits.toLocaleString('en-IN')}`, sub: 'All journal entries', color: 'var(--success)' },
        ].map(k => (
          <div key={k.label} style={{ background: '#FFFFFF', borderRadius: 10, border: '1px solid var(--border)', padding: '16px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.04)' }}>
            <div style={{ fontSize: 11, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 500 }}>{k.label}</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: k.color, marginTop: 4 }}>{k.value}</div>
            <div style={{ fontSize: 11.5, color: 'var(--muted-foreground)', marginTop: 2 }}>{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Journal entries */}
      <div style={{ background: '#FFFFFF', borderRadius: 10, border: '1px solid var(--border)', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', overflow: 'hidden' }}>
        {/* Toolbar */}
        <div style={{ padding: '12px 18px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 10, alignItems: 'center' }}>
          <div style={{ position: 'relative', maxWidth: 280 }}>
            <span style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', fontSize: 13, color: 'var(--muted-foreground)' }}></span>
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search account, narration or ref..."
              style={{ height: 32, paddingLeft: 12, paddingRight: 10, width: 260, border: '1px solid var(--border)', borderRadius: 6, outline: 'none', fontSize: 12.5, fontFamily: 'inherit', background: 'var(--background)' }}
              onFocus={e => (e.currentTarget.style.borderColor = 'var(--accent)')}
              onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')}
            />
          </div>
          <div style={{ flex: 1 }} />
          <ToolBtn label="Print" onClick={() => window.print()} />
          <button
            onClick={() => setShowNew(v => !v)}
            style={{ height: 32, padding: '0 14px', borderRadius: 6, border: 'none', background: 'var(--accent)', color: '#FFFFFF', cursor: 'pointer', fontSize: 13, fontWeight: 600, fontFamily: 'inherit' }}
          >{showNew ? 'Close Form' : '+ New Entry'}</button>
        </div>

        {/* New entry form */}
        {showNew && (
          <div style={{ padding: '16px 18px', background: '#EEF4FB', borderBottom: '1px solid #BDD4EE' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--foreground)' }}>New Manual Journal Entry</div>
              <span style={{ fontSize: 12, fontWeight: 600, color: draftBalanced ? '#0F2A44' : '#0F2A44' }}>
                {draftBalanced ? '✓ Balanced' : `Dr ₹${draftDebit.toLocaleString('en-IN')} / Cr ₹${draftCredit.toLocaleString('en-IN')} (Diff ₹${draftDiff.toLocaleString('en-IN')})`}
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '160px 180px 1fr', gap: 12, marginBottom: 12 }}>
              <div>
                <label htmlFor="je-date" style={lblSt}>Date</label>
                <input id="je-date" type="date" value={date} onChange={e => setDate(e.target.value)} style={fieldSt} />
              </div>
              <div>
                <label htmlFor="je-ref" style={lblSt}>Reference No.</label>
                <input id="je-ref" value={refNo} onChange={e => setRefNo(e.target.value)} placeholder="Optional" style={fieldSt} />
              </div>
              <div>
                <label htmlFor="je-narration" style={lblSt}>Narration *</label>
                <input id="je-narration" value={narration} onChange={e => setNarration(e.target.value)} placeholder="Brief description of transaction" style={fieldSt} />
              </div>
            </div>

            <div style={{ background: '#FFFFFF', borderRadius: 8, border: '1px solid var(--border)', overflow: 'hidden', marginBottom: 12 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'var(--background)' }}>
                    {['Account', 'Debit (₹)', 'Credit (₹)', ''].map(h => (
                      <th key={h} style={{ padding: '8px 12px', textAlign: h === 'Account' ? 'left' : 'right', fontSize: 11, fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', borderBottom: '1px solid var(--border)' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {lines.map(line => (
                    <tr key={line.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '7px 10px' }}>
                        <select
                          aria-label="Journal line account"
                          value={line.account}
                          onChange={e => updateLine(line.id, 'account', e.target.value)}
                          style={{ ...fieldSt, height: 30, width: '100%' }}
                        >
                          <option value="">Select account...</option>
                          {accounts.map(a => (
                            <option key={a.id} value={a.name}>{a.code} — {a.name}</option>
                          ))}
                        </select>
                      </td>
                      <td style={{ padding: '7px 10px', width: 130 }}>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={line.debit}
                          onChange={e => updateLine(line.id, 'debit', e.target.value)}
                          placeholder="0.00"
                          style={{ ...fieldSt, height: 30, textAlign: 'right' }}
                        />
                      </td>
                      <td style={{ padding: '7px 10px', width: 130 }}>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={line.credit}
                          onChange={e => updateLine(line.id, 'credit', e.target.value)}
                          placeholder="0.00"
                          style={{ ...fieldSt, height: 30, textAlign: 'right' }}
                        />
                      </td>
                      <td style={{ padding: '7px 10px', width: 40, textAlign: 'center' }}>
                        <button
                          type="button"
                          aria-label="Remove line"
                          disabled={lines.length <= 2}
                          onClick={() => setLines(prev => prev.filter(item => item.id !== line.id))}
                          style={{
                            width: 24, height: 24, borderRadius: 4, border: '1px solid var(--border)',
                            background: 'transparent', cursor: lines.length <= 2 ? 'not-allowed' : 'pointer',
                            color: lines.length <= 2 ? 'var(--muted-foreground)' : 'var(--danger)', fontSize: 14,
                          }}
                        >×</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={() => setLines(prev => [...prev, makeBlankLine()])}
                style={{ padding: '7px 14px', borderRadius: 6, border: '1px solid var(--border)', background: '#FFFFFF', cursor: 'pointer', fontSize: 12.5, fontFamily: 'inherit', color: 'var(--accent)' }}
              >+ Add Row</button>
              <div style={{ flex: 1 }} />
              <button
                type="button"
                onClick={() => { resetForm(); setShowNew(false) }}
                style={{ padding: '7px 14px', borderRadius: 6, border: '1px solid var(--border)', background: '#FFFFFF', cursor: 'pointer', fontSize: 12.5, fontFamily: 'inherit' }}
              >Cancel</button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveEntry}
                style={{ padding: '7px 16px', borderRadius: 6, border: 'none', background: saving ? '#BDD4EE' : 'var(--accent)', color: '#FFFFFF', cursor: saving ? 'not-allowed' : 'pointer', fontSize: 13, fontWeight: 600, fontFamily: 'inherit' }}
              >{saving ? 'Posting…' : 'Save Entry'}</button>
            </div>
          </div>
        )}

        {/* Entries list */}
        <div>
          {filtered.map(je => {
            const isExpanded = expanded === je.id
            const totalDebit = roundMoney(je.entries.reduce((s, e) => s + e.debit, 0))
            const totalCredit = roundMoney(je.entries.reduce((s, e) => s + e.credit, 0))
            const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01

            return (
              <div key={je.id} style={{ borderBottom: '1px solid var(--border)' }}>
                <div
                  onClick={() => setExpanded(isExpanded ? null : je.id)}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '28px 100px 120px 1fr 130px 120px 100px',
                    gap: 0, padding: '12px 18px', cursor: 'pointer', alignItems: 'center',
                    background: isExpanded ? '#EEF4FB' : '#FFFFFF',
                    transition: 'background 0.1s',
                  }}
                  onMouseEnter={e => { if (!isExpanded) e.currentTarget.style.background = '#F1F5F9' }}
                  onMouseLeave={e => { if (!isExpanded) e.currentTarget.style.background = '#FFFFFF' }}
                >
                  <span style={{ fontSize: 11, color: 'var(--muted-foreground)', transform: isExpanded ? 'rotate(90deg)' : 'none', display: 'inline-block', transition: 'transform 0.15s' }}>▶</span>
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--accent)' }}>{je.id}</span>
                  <span style={{ fontSize: 12.5, color: 'var(--muted-foreground)' }}>{je.date}</span>
                  <span style={{ fontSize: 13, color: 'var(--foreground)', fontWeight: 500 }}>{je.narration}</span>
                  <span style={{ fontSize: 12, color: 'var(--muted-foreground)', fontFamily: 'monospace' }}>{je.ref}</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--danger)', textAlign: 'right' }}>₹{totalDebit.toLocaleString('en-IN')}</span>
                  <span style={{ fontSize: 11.5, color: isBalanced ? 'var(--success)' : 'var(--danger)', textAlign: 'right', fontWeight: 600 }}>
                    {isBalanced ? '✓ Balanced' : 'Error'}
                  </span>
                </div>

                {isExpanded && (
                  <div style={{ background: '#F1F5F9', borderTop: '1px solid var(--border)', padding: '0 0 12px 46px' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr>
                          <th style={{ padding: '8px 16px', textAlign: 'left', fontSize: 11, fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Account</th>
                          <th style={{ padding: '8px 16px', textAlign: 'right', fontSize: 11, fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Debit (₹)</th>
                          <th style={{ padding: '8px 16px', textAlign: 'right', fontSize: 11, fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Credit (₹)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {je.entries.map((line, li) => (
                          <tr key={li}>
                            <td style={{ padding: '8px 16px', fontSize: 13, color: 'var(--foreground)', paddingLeft: line.credit > 0 ? 40 : 16 }}>
                              {line.credit > 0 ? '↳ ' : ''}{line.account}
                            </td>
                            <td style={{ padding: '8px 16px', textAlign: 'right', fontSize: 13, fontWeight: line.debit > 0 ? 600 : 400, color: line.debit > 0 ? 'var(--danger)' : 'var(--muted-foreground)' }}>
                              {line.debit > 0 ? line.debit.toLocaleString('en-IN') : '—'}
                            </td>
                            <td style={{ padding: '8px 16px', textAlign: 'right', fontSize: 13, fontWeight: line.credit > 0 ? 600 : 400, color: line.credit > 0 ? 'var(--success)' : 'var(--muted-foreground)' }}>
                              {line.credit > 0 ? line.credit.toLocaleString('en-IN') : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr style={{ borderTop: '1px solid var(--border)' }}>
                          <td style={{ padding: '8px 16px', fontSize: 12, fontWeight: 600, color: 'var(--muted-foreground)' }}>Total · By {je.createdBy}</td>
                          <td style={{ padding: '8px 16px', textAlign: 'right', fontSize: 13, fontWeight: 700, color: 'var(--danger)' }}>{totalDebit.toLocaleString('en-IN')}</td>
                          <td style={{ padding: '8px 16px', textAlign: 'right', fontSize: 13, fontWeight: 700, color: 'var(--success)' }}>{totalCredit.toLocaleString('en-IN')}</td>
                        </tr>
                      </tfoot>
                    </table>
                    <div style={{ display: 'flex', gap: 6, paddingRight: 18, marginTop: 8, justifyContent: 'flex-end' }}>
                      <SmBtn label="Print" onClick={() => window.print()} />
                    </div>
                  </div>
                )}
              </div>
            )
          })}

          {filtered.length === 0 && (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted-foreground)', fontSize: 14 }}>
              No journal entries found
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ padding: '10px 18px', background: 'var(--background)', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--muted-foreground)' }}>
          <span>Showing {filtered.length} of {journalEntries.length} entries</span>
          <span>{fy.label} · {fy.rangeText}</span>
        </div>
      </div>
    </div>
  )
}

const lblSt: React.CSSProperties = {
  display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--foreground)', marginBottom: 4,
}
const fieldSt: React.CSSProperties = {
  height: 32, width: '100%', padding: '0 10px', border: '1px solid var(--border)',
  borderRadius: 6, outline: 'none', fontSize: 12.5, fontFamily: 'inherit',
  background: '#FFFFFF', boxSizing: 'border-box',
}

function ToolBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} style={{ height: 32, padding: '0 12px', borderRadius: 6, border: '1px solid var(--border)', background: '#FFFFFF', color: 'var(--secondary-foreground)', cursor: 'pointer', fontSize: 12.5, fontFamily: 'inherit', fontWeight: 500 }}
      onMouseEnter={e => (e.currentTarget.style.background = 'var(--muted)')}
      onMouseLeave={e => (e.currentTarget.style.background = '#FFFFFF')}
    >{label}</button>
  )
}

function SmBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} style={{ padding: '4px 10px', borderRadius: 5, border: '1px solid var(--border)', background: '#FFFFFF', color: 'var(--secondary-foreground)', cursor: 'pointer', fontSize: 11.5, fontFamily: 'inherit' }}
      onMouseEnter={e => (e.currentTarget.style.background = 'var(--muted)')}
      onMouseLeave={e => (e.currentTarget.style.background = '#FFFFFF')}
    >{label}</button>
  )
}
