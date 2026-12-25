import { useEffect, useState } from 'react'
import {
  CUSTOMER_GROUP_LABELS as GROUP_LABELS,
  CUSTOMER_GROUP_COLORS as GROUP_COLORS,
  CUSTOMER_STATUS_CONFIG as STATUS_CONFIG,
} from '../../constants/customers'
import type { Customer, CustomerStatus } from '../../types/customers'
import { getInitials } from '../../constants/employees'

interface Props {
  customer: Customer
  onClose: () => void
  onEdit?: (c: Customer) => void
  onSaveNotes?: (id: string, notes: string) => Promise<void>
  onSetStatus?: (id: string, status: CustomerStatus) => Promise<void>
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
}

type Tab = 'overview' | 'ledger' | 'invoices' | 'notes'

export default function CustomerDetailDrawer({ customer: c, onClose, onEdit, onSaveNotes, onSetStatus }: Props) {
  const [tab, setTab] = useState<Tab>('overview')
  const gc = GROUP_COLORS[c.group] ?? { bg: '#F1F5F9', color: '#475569' }
  const sc = STATUS_CONFIG[c.status] ?? { label: c.status, bg: '#F1F5F9', color: '#475569' }
  const initials = getInitials(c.name)
  const creditUsedPct = c.creditLimit > 0 ? Math.min(100, Math.round((c.outstanding / c.creditLimit) * 100)) : 0

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 100 }} />
      <div role="dialog" aria-modal="true" style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: 700, maxWidth: '96vw', background: '#FFFFFF', zIndex: 101, display: 'flex', flexDirection: 'column', boxShadow: '-8px 0 32px rgba(0,0,0,0.12)' }}>
        <div style={{ background: 'var(--primary)', padding: '20px 24px', display: 'flex', gap: 14, alignItems: 'flex-start', flexShrink: 0 }}>
          <div style={{ width: 52, height: 52, borderRadius: '50%', background: gc.bg, color: gc.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 800, flexShrink: 0 }}>
            {initials}
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ fontSize: 19, fontWeight: 700, color: '#FFFFFF' }}>{c.name}</div>
              <span style={{ padding: '2px 10px', borderRadius: 20, fontSize: 11.5, fontWeight: 600, background: sc.bg, color: sc.color }}>{sc.label}</span>
            </div>
            <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.7)', marginTop: 3 }}>
              {c.id} · {c.contact} · {GROUP_LABELS[c.group] ?? c.group}
            </div>
            <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.6)', marginTop: 2 }}>
              {c.phone}
              {c.altPhone ? ` · ${c.altPhone}` : ''}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {onEdit && <DBtn label="Edit" onClick={() => onEdit(c)} />}
            <button aria-label="Close customer drawer" onClick={onClose} style={{ width: 32, height: 32, borderRadius: 6, border: '1px solid rgba(255,255,255,0.2)', background: 'transparent', cursor: 'pointer', fontSize: 18, color: 'rgba(255,255,255,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              ×
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', background: '#FFFFFF', flexShrink: 0 }}>
          {(['overview', 'ledger', 'invoices', 'notes'] as Tab[]).map(t => (
            <button key={t} onClick={() => setTab(t)} style={{ padding: '12px 20px', border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 13, fontFamily: 'inherit', fontWeight: tab === t ? 600 : 400, color: tab === t ? 'var(--accent)' : 'var(--muted-foreground)', borderBottom: tab === t ? '2px solid var(--accent)' : '2px solid transparent', textTransform: 'capitalize' }}>
              {t}
            </button>
          ))}
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
          {tab === 'overview' && <OverviewTab c={c} creditUsedPct={creditUsedPct} />}
          {tab === 'ledger' && <LedgerTab c={c} />}
          {tab === 'invoices' && <InvoicesTab c={c} />}
          {tab === 'notes' && <NotesTab c={c} onEdit={onEdit} onSaveNotes={onSaveNotes} onSetStatus={onSetStatus} />}
        </div>
      </div>
    </>
  )
}

function OverviewTab({ c, creditUsedPct }: { c: Customer; creditUsedPct: number }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {c.outstanding > 0 && (
        <div style={{ background: c.status === 'blocked' ? '#F1F5F9' : '#F6F8FA', border: `1px solid ${c.status === 'blocked' ? '#CBD5E1' : '#CBD5E1'}`, borderRadius: 8, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 20 }}>{c.status === 'blocked' ? '' : ''}</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: c.status === 'blocked' ? 'var(--danger)' : '#0F2A44' }}>
              ₹{c.outstanding.toLocaleString('en-IN')} outstanding
            </div>
            {c.notes && <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 2 }}>{c.notes}</div>}
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
        {[
          { label: 'Total Business', value: `₹${c.totalBusiness.toLocaleString('en-IN')}`, sub: `Since ${c.since}`, color: 'var(--primary)' },
          { label: 'Outstanding', value: `₹${c.outstanding.toLocaleString('en-IN')}`, sub: c.outstanding > 0 ? 'Needs collection' : 'All clear', color: c.outstanding > 0 ? 'var(--danger)' : 'var(--success)' },
          { label: 'Credit Limit', value: `₹${c.creditLimit.toLocaleString('en-IN')}`, sub: c.creditLimit > 0 ? `${creditUsedPct}% used` : 'No limit set', color: 'var(--accent)' },
        ].map(k => (
          <div key={k.label} style={{ background: 'var(--background)', borderRadius: 8, padding: '14px', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: 11, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{k.label}</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: k.color, marginTop: 4 }}>{k.value}</div>
            <div style={{ fontSize: 11.5, color: 'var(--muted-foreground)', marginTop: 3 }}>{k.sub}</div>
          </div>
        ))}
      </div>

      <div style={{ background: 'var(--background)', borderRadius: 8, padding: '14px 16px', border: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 8 }}>
          <span style={{ fontWeight: 600, color: 'var(--foreground)' }}>Credit Utilisation</span>
          <span style={{ color: creditUsedPct > 80 ? 'var(--danger)' : 'var(--muted-foreground)', fontWeight: 600 }}>
            {c.creditLimit > 0 ? `${creditUsedPct}%` : '—'}
          </span>
        </div>
        <div style={{ height: 8, background: '#E2E8F0', borderRadius: 4 }}>
          <div style={{ height: '100%', borderRadius: 4, transition: 'width 0.4s ease', width: `${creditUsedPct}%`, background: creditUsedPct > 80 ? 'var(--danger)' : creditUsedPct > 50 ? 'var(--warning)' : 'var(--success)' }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--muted-foreground)', marginTop: 5 }}>
          <span>₹{c.outstanding.toLocaleString('en-IN')} used</span>
          <span>₹{c.creditLimit.toLocaleString('en-IN')} limit</span>
        </div>
      </div>

      <div style={{ background: '#FFFFFF', borderRadius: 8, border: '1px solid var(--border)', overflow: 'hidden' }}>
        <div style={{ padding: '12px 16px', background: 'var(--background)', borderBottom: '1px solid var(--border)', fontSize: 13, fontWeight: 600, color: 'var(--foreground)' }}>
          Contact Information
        </div>
        <div>
          {[
            { icon: '', label: 'Primary Phone', value: c.phone },
            c.altPhone ? { icon: '', label: 'Alt. Phone', value: c.altPhone } : null,
            c.email ? { icon: '', label: 'Email', value: c.email } : null,
            { icon: '', label: 'Address', value: [c.address, c.city, c.state, c.pincode].filter(Boolean).join(', ') || '—' },
            c.gstin ? { icon: '', label: 'GSTIN', value: c.gstin } : null,
            c.pan ? { icon: '', label: 'PAN', value: c.pan } : null,
            { icon: '', label: 'Customer Since', value: c.since },
            { icon: '', label: 'Last Transaction', value: c.lastTransaction },
          ]
            .filter(Boolean)
            .map((row: any) => (
              <div key={row.label} style={{ display: 'flex', gap: 12, padding: '10px 16px', borderBottom: '1px solid var(--border)' }}>
                <span style={{ fontSize: 15, width: 22, flexShrink: 0 }}>{row.icon}</span>
                <span style={{ fontSize: 12, color: 'var(--muted-foreground)', width: 130, flexShrink: 0 }}>{row.label}</span>
                <span style={{ fontSize: 13, color: 'var(--foreground)', fontWeight: 500 }}>{row.value}</span>
              </div>
            ))}
        </div>
      </div>
    </div>
  )
}

function LedgerTab({ c }: { c: Customer }) {
  return (
    <div style={{ background: '#FFFFFF', borderRadius: 8, border: '1px solid var(--border)', overflow: 'hidden' }}>
      <div style={{ padding: '12px 16px', background: 'var(--background)', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--foreground)' }}>Account Ledger</span>
        <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>{c.transactions.length} entries</span>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ background: '#F6F8FA' }}>
            {['Date', 'Type', 'Reference', 'Debit', 'Credit', 'Balance'].map(h => (
              <th key={h} style={{ padding: '9px 14px', textAlign: h === 'Debit' || h === 'Credit' || h === 'Balance' ? 'right' : 'left', fontSize: 11, fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', borderBottom: '1px solid var(--border)' }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {c.transactions.length === 0 ? (
            <tr>
              <td colSpan={6} style={{ padding: 28, textAlign: 'center', fontSize: 13, color: 'var(--muted-foreground)' }}>
                No ledger entries recorded yet.
              </td>
            </tr>
          ) : (
            c.transactions.map((t, i) => {
              const isInvoice = t.type === 'invoice'
              return (
                <tr key={t.id} style={{ borderBottom: i < c.transactions.length - 1 ? '1px solid var(--border)' : 'none' }}>
                  <td style={{ padding: '11px 14px', fontSize: 12.5, color: 'var(--muted-foreground)' }}>{t.date}</td>
                  <td style={{ padding: '11px 14px' }}>
                    <span style={{ padding: '2px 8px', borderRadius: 4, fontSize: 11.5, fontWeight: 600, background: isInvoice ? '#EEF4FB' : '#E8EDF2', color: isInvoice ? '#0F2A44' : '#0F2A44' }}>
                      {isInvoice ? 'Invoice' : 'Payment'}
                    </span>
                  </td>
                  <td style={{ padding: '11px 14px', fontSize: 13, fontWeight: 500, color: 'var(--accent)' }}>{t.ref}</td>
                  <td style={{ padding: '11px 14px', textAlign: 'right', fontSize: 13, fontWeight: 600, color: isInvoice ? 'var(--danger)' : 'var(--muted-foreground)' }}>
                    {isInvoice ? `₹${t.amount.toLocaleString('en-IN')}` : '—'}
                  </td>
                  <td style={{ padding: '11px 14px', textAlign: 'right', fontSize: 13, fontWeight: 600, color: !isInvoice ? 'var(--success)' : 'var(--muted-foreground)' }}>
                    {!isInvoice ? `₹${Math.abs(t.amount).toLocaleString('en-IN')}` : '—'}
                  </td>
                  <td style={{ padding: '11px 14px', textAlign: 'right', fontSize: 13, fontWeight: 700, color: t.balance > 0 ? 'var(--danger)' : 'var(--success)' }}>
                    {t.balance > 0 ? `₹${t.balance.toLocaleString('en-IN')}` : '₹0'}
                  </td>
                </tr>
              )
            })
          )}
        </tbody>
        <tfoot>
          <tr style={{ background: 'var(--background)', borderTop: '2px solid var(--border)' }}>
            <td colSpan={5} style={{ padding: '11px 14px', fontSize: 13, fontWeight: 700, color: 'var(--foreground)', textAlign: 'right' }}>Closing Balance</td>
            <td style={{ padding: '11px 14px', textAlign: 'right', fontSize: 14, fontWeight: 800, color: c.outstanding > 0 ? 'var(--danger)' : 'var(--success)' }}>
              {c.outstanding > 0 ? `₹${c.outstanding.toLocaleString('en-IN')} Dr` : '₹0'}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

function InvoicesTab({ c }: { c: Customer }) {
  const invRefs = c.transactions.filter(t => t.type === 'invoice')
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {invRefs.length === 0 && (
        <div style={{ color: 'var(--muted-foreground)', fontSize: 14, textAlign: 'center', padding: 40 }}>No invoices found</div>
      )}
      {invRefs.map(inv => (
        <div key={inv.id} style={{ background: '#FFFFFF', border: '1px solid var(--border)', borderRadius: 8, padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 38, height: 38, borderRadius: 8, background: '#EEF4FB', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, flexShrink: 0 }}></div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)' }}>{inv.ref}</div>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 2 }}>{inv.date}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--foreground)' }}>₹{inv.amount.toLocaleString('en-IN')}</div>
            <div style={{ fontSize: 12, color: inv.balance > 0 ? 'var(--danger)' : 'var(--success)', fontWeight: 600, marginTop: 2 }}>
              {inv.balance > 0 ? `₹${inv.balance.toLocaleString('en-IN')} balance` : 'Paid'}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

function NotesTab({
  c,
  onEdit,
  onSaveNotes,
  onSetStatus,
}: {
  c: Customer
  onEdit?: (c: Customer) => void
  onSaveNotes?: (id: string, notes: string) => Promise<void>
  onSetStatus?: (id: string, status: CustomerStatus) => Promise<void>
}) {
  const [note, setNote] = useState(c.notes || '')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setNote(c.notes || '')
  }, [c.id, c.notes])

  const nextStatus: CustomerStatus = c.status === 'blocked' ? 'active' : 'blocked'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--foreground)', marginBottom: 8 }}>Internal Notes</div>
        <textarea
          value={note}
          onChange={e => setNote(e.target.value)}
          rows={6}
          placeholder="Add notes about this customer — payment behavior, special terms, contacts..."
          style={{ width: '100%', padding: '12px', border: '1px solid var(--border)', borderRadius: 8, outline: 'none', fontSize: 13, fontFamily: 'inherit', color: 'var(--foreground)', resize: 'vertical', lineHeight: 1.6, boxSizing: 'border-box' }}
        />
      </div>
      <button
        disabled={saving}
        onClick={async () => {
          setSaving(true)
          try {
            await onSaveNotes?.(c.id, note)
          } finally {
            setSaving(false)
          }
        }}
        style={{ padding: '9px 20px', borderRadius: 6, border: 'none', background: 'var(--accent)', color: '#FFFFFF', cursor: saving ? 'not-allowed' : 'pointer', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', alignSelf: 'flex-start' }}
      >
        {saving ? 'Saving…' : 'Save Notes'}
      </button>

      <div style={{ marginTop: 8 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--foreground)', marginBottom: 10 }}>Account Actions</div>
        <div style={{ display: 'flex', gap: 10 }}>
          {onEdit && (
            <button onClick={() => onEdit(c)} style={{ padding: '8px 16px', borderRadius: 6, border: '1px solid var(--border)', background: '#FFFFFF', cursor: 'pointer', fontSize: 13, fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 6 }}>
              Edit Customer
            </button>
          )}
          {onSetStatus && (
            <button
              onClick={() => void onSetStatus(c.id, nextStatus)}
              style={{
                padding: '8px 16px',
                borderRadius: 6,
                border: `1px solid ${c.status === 'blocked' ? 'var(--success)' : 'var(--danger)'}`,
                background: '#FFFFFF',
                color: c.status === 'blocked' ? 'var(--success)' : 'var(--danger)',
                cursor: 'pointer',
                fontSize: 13,
                fontFamily: 'inherit',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              {c.status === 'blocked' ? '✓ Unblock Account' : 'Block Account'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function DBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid rgba(255,255,255,0.25)', background: 'rgba(255,255,255,0.1)', color: '#FFFFFF', cursor: 'pointer', fontSize: 12.5, fontFamily: 'inherit', fontWeight: 500 }}>
      {label}
    </button>
  )
}
