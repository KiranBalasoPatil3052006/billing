import { useEffect, useState } from 'react'
import {
  SUPPLIER_CATEGORY_CONFIG as CATEGORY_CONFIG,
  SUPPLIER_STATUS_CONFIG as STATUS_CONFIG,
} from '../../constants/suppliers'
import type { Supplier } from '../../types/suppliers'
import { getInitials } from '../../constants/employees'

interface Props {
  supplier: Supplier
  onClose: () => void
  onEdit?: (s: Supplier) => void
  onSaveNotes?: (id: string, notes: string) => Promise<void>
  onSetStatus?: (id: string, status: Supplier['status']) => Promise<void>
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
}

type Tab = 'overview' | 'ledger' | 'orders' | 'notes'

export default function SupplierDetailDrawer({ supplier: s, onClose, onEdit, onSaveNotes, onSetStatus }: Props) {
  const [tab, setTab] = useState<Tab>('overview')
  const cc = CATEGORY_CONFIG[s.category] ?? { label: s.category, bg: '#F1F5F9', color: '#475569' }
  const sc = STATUS_CONFIG[s.status] ?? { label: s.status, bg: '#F1F5F9', color: '#475569' }
  const initials = getInitials(s.name)
  const creditUsedPct = s.creditLimit > 0 ? Math.min(100, Math.round((s.outstanding / s.creditLimit) * 100)) : 0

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
          <div style={{ width: 52, height: 52, borderRadius: '50%', background: cc.bg, color: cc.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 800, flexShrink: 0 }}>{initials}</div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ fontSize: 19, fontWeight: 700, color: '#FFFFFF' }}>{s.name}</div>
              <span style={{ padding: '2px 10px', borderRadius: 20, fontSize: 11.5, fontWeight: 600, background: sc.bg, color: sc.color }}>{sc.label}</span>
            </div>
            <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.7)', marginTop: 3 }}>
              {s.id} · {s.contact} · {cc.label}
            </div>
            <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.6)', marginTop: 2 }}>
              {s.phone}{s.altPhone ? ` · ${s.altPhone}` : ''}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {onEdit && <HBtn label="Edit" onClick={() => onEdit(s)} />}
            <button aria-label="Close supplier drawer" onClick={onClose} style={{ width: 32, height: 32, borderRadius: 6, border: '1px solid rgba(255,255,255,0.2)', background: 'transparent', cursor: 'pointer', fontSize: 18, color: 'rgba(255,255,255,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>×</button>
          </div>
        </div>

        <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', background: '#FFFFFF', flexShrink: 0 }}>
          {([
            { id: 'overview', label: 'Overview' },
            { id: 'ledger', label: 'Ledger' },
            { id: 'orders', label: 'Purchase Orders' },
            { id: 'notes', label: 'Notes' },
          ] as { id: Tab; label: string }[]).map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{ padding: '12px 20px', border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 13, fontFamily: 'inherit', fontWeight: tab === t.id ? 600 : 400, color: tab === t.id ? 'var(--accent)' : 'var(--muted-foreground)', borderBottom: tab === t.id ? '2px solid var(--accent)' : '2px solid transparent', whiteSpace: 'nowrap' }}>
              {t.label}
            </button>
          ))}
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
          {tab === 'overview' && <OverviewTab s={s} creditUsedPct={creditUsedPct} />}
          {tab === 'ledger' && <LedgerTab s={s} />}
          {tab === 'orders' && <OrdersTab s={s} />}
          {tab === 'notes' && <NotesTab s={s} onEdit={onEdit} onSaveNotes={onSaveNotes} onSetStatus={onSetStatus} />}
        </div>
      </div>
    </>
  )
}

function OverviewTab({ s, creditUsedPct }: { s: Supplier; creditUsedPct: number }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {s.outstanding > 0 && (
        <div style={{ background: s.status === 'blocked' ? '#F1F5F9' : '#F6F8FA', border: `1px solid ${s.status === 'blocked' ? '#CBD5E1' : '#CBD5E1'}`, borderRadius: 8, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 20 }}>{s.status === 'blocked' ? '' : ''}</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: s.status === 'blocked' ? 'var(--danger)' : '#0F2A44' }}>
              ₹{s.outstanding.toLocaleString('en-IN')} payable to {s.name}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 2 }}>Open Purchases to record a payment against a purchase order.</div>
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
        {[
          { label: 'Total Purchases', value: `₹${s.totalPurchases.toLocaleString('en-IN')}`, sub: `Since ${s.since}`, color: 'var(--primary)' },
          { label: 'Payable', value: `₹${s.outstanding.toLocaleString('en-IN')}`, sub: s.outstanding > 0 ? 'Needs payment' : 'All settled', color: s.outstanding > 0 ? 'var(--danger)' : 'var(--success)' },
          { label: 'Credit Limit', value: `₹${s.creditLimit.toLocaleString('en-IN')}`, sub: s.creditLimit > 0 ? `${creditUsedPct}% utilized` : 'No limit set', color: 'var(--accent)' },
        ].map(k => (
          <div key={k.label} style={{ background: 'var(--background)', borderRadius: 8, padding: '14px', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: 11, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{k.label}</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: k.color, marginTop: 4 }}>{k.value}</div>
            <div style={{ fontSize: 11.5, color: 'var(--muted-foreground)', marginTop: 3 }}>{k.sub}</div>
          </div>
        ))}
      </div>

      <div style={{ background: '#FFFFFF', borderRadius: 8, border: '1px solid var(--border)', overflow: 'hidden' }}>
        <div style={{ padding: '12px 16px', background: 'var(--background)', borderBottom: '1px solid var(--border)', fontSize: 13, fontWeight: 600, color: 'var(--foreground)' }}>
          Supplier Information
        </div>
        <div>
          {[
            { icon: '', label: 'Primary Phone', value: s.phone },
            s.altPhone ? { icon: '', label: 'Alt. Phone', value: s.altPhone } : null,
            s.email ? { icon: '', label: 'Email', value: s.email } : null,
            { icon: '', label: 'Address', value: [s.address, s.city, s.state, s.pincode].filter(Boolean).join(', ') || '—' },
            s.gstin ? { icon: '', label: 'GSTIN', value: s.gstin } : null,
            s.pan ? { icon: '', label: 'PAN', value: s.pan } : null,
            { icon: '', label: 'Supplier Since', value: s.since },
            { icon: '', label: 'Last Transaction', value: s.lastTransaction },
            { icon: '', label: 'Payment Terms', value: s.paymentTerms },
            s.bankName ? { icon: '', label: 'Bank', value: `${s.bankName}${s.accountNumber ? ` · A/c ${s.accountNumber}` : ''}${s.ifsc ? ` (${s.ifsc})` : ''}` } : null,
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

function LedgerTab({ s }: { s: Supplier }) {
  return (
    <div style={{ background: '#FFFFFF', borderRadius: 8, border: '1px solid var(--border)', overflow: 'hidden' }}>
      <div style={{ padding: '12px 16px', background: 'var(--background)', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--foreground)' }}>Account Ledger</span>
        <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>{s.transactions.length} entries</span>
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
          {s.transactions.length === 0 ? (
            <tr>
              <td colSpan={6} style={{ padding: 28, textAlign: 'center', fontSize: 13, color: 'var(--muted-foreground)' }}>No ledger entries recorded yet.</td>
            </tr>
          ) : (
            s.transactions.map((t, i) => {
              const isPurchase = t.type === 'purchase'
              return (
                <tr key={t.id} style={{ borderBottom: i < s.transactions.length - 1 ? '1px solid var(--border)' : 'none' }}>
                  <td style={{ padding: '11px 14px', fontSize: 12.5, color: 'var(--muted-foreground)' }}>{t.date}</td>
                  <td style={{ padding: '11px 14px' }}>
                    <span style={{ padding: '2px 8px', borderRadius: 4, fontSize: 11.5, fontWeight: 600, background: isPurchase ? '#EEF4FB' : '#E8EDF2', color: isPurchase ? '#0F2A44' : '#0F2A44' }}>
                      {isPurchase ? 'Purchase' : 'Payment'}
                    </span>
                  </td>
                  <td style={{ padding: '11px 14px', fontSize: 13, fontWeight: 500, color: 'var(--accent)' }}>{t.ref}</td>
                  <td style={{ padding: '11px 14px', textAlign: 'right', fontSize: 13, fontWeight: 600, color: isPurchase ? 'var(--danger)' : 'var(--muted-foreground)' }}>
                    {isPurchase ? `₹${t.amount.toLocaleString('en-IN')}` : '—'}
                  </td>
                  <td style={{ padding: '11px 14px', textAlign: 'right', fontSize: 13, fontWeight: 600, color: !isPurchase ? 'var(--success)' : 'var(--muted-foreground)' }}>
                    {!isPurchase ? `₹${Math.abs(t.amount).toLocaleString('en-IN')}` : '—'}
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
            <td style={{ padding: '11px 14px', textAlign: 'right', fontSize: 14, fontWeight: 800, color: s.outstanding > 0 ? 'var(--danger)' : 'var(--success)' }}>
              {s.outstanding > 0 ? `₹${s.outstanding.toLocaleString('en-IN')} Cr` : '₹0'}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

function OrdersTab({ s }: { s: Supplier }) {
  const poRefs = s.transactions.filter(t => t.type === 'purchase')
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {poRefs.length === 0 && <div style={{ color: 'var(--muted-foreground)', fontSize: 14, textAlign: 'center', padding: 40 }}>No purchase orders found</div>}
      {poRefs.map(po => (
        <div key={po.id} style={{ background: '#FFFFFF', border: '1px solid var(--border)', borderRadius: 8, padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 38, height: 38, borderRadius: 8, background: '#EEF4FB', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, flexShrink: 0 }}></div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)' }}>{po.ref}</div>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 2 }}>{po.date}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--foreground)' }}>₹{po.amount.toLocaleString('en-IN')}</div>
            <div style={{ fontSize: 12, color: po.balance > 0 ? 'var(--danger)' : 'var(--success)', fontWeight: 600, marginTop: 2 }}>
              {po.balance > 0 ? `₹${po.balance.toLocaleString('en-IN')} balance` : 'Paid'}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

function NotesTab({
  s,
  onEdit,
  onSaveNotes,
  onSetStatus,
}: {
  s: Supplier
  onEdit?: (s: Supplier) => void
  onSaveNotes?: (id: string, notes: string) => Promise<void>
  onSetStatus?: (id: string, status: Supplier['status']) => Promise<void>
}) {
  const [note, setNote] = useState(s.notes || '')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setNote(s.notes || '')
  }, [s.id, s.notes])

  const nextStatus: Supplier['status'] = s.status === 'blocked' ? 'active' : 'blocked'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--foreground)', marginBottom: 8 }}>Internal Notes</div>
        <textarea value={note} onChange={e => setNote(e.target.value)} rows={6} placeholder="Add notes about this supplier..." style={{ width: '100%', padding: '12px', border: '1px solid var(--border)', borderRadius: 8, outline: 'none', fontSize: 13, fontFamily: 'inherit', color: 'var(--foreground)', resize: 'vertical', lineHeight: 1.6, boxSizing: 'border-box' }} />
      </div>
      <button
        disabled={saving}
        onClick={async () => {
          setSaving(true)
          try {
            await onSaveNotes?.(s.id, note)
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
            <button onClick={() => onEdit(s)} style={{ padding: '8px 16px', borderRadius: 6, border: '1px solid var(--border)', background: '#FFFFFF', cursor: 'pointer', fontSize: 13, fontFamily: 'inherit' }}>
              Edit Supplier
            </button>
          )}
          {onSetStatus && (
            <button onClick={() => void onSetStatus(s.id, nextStatus)} style={{ padding: '8px 16px', borderRadius: 6, border: `1px solid ${s.status === 'blocked' ? 'var(--success)' : 'var(--danger)'}`, background: '#FFFFFF', cursor: 'pointer', fontSize: 13, fontFamily: 'inherit', color: s.status === 'blocked' ? 'var(--success)' : 'var(--danger)' }}>
              {s.status === 'blocked' ? '✓ Unblock Account' : 'Block Account'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function HBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid rgba(255,255,255,0.25)', background: 'rgba(255,255,255,0.1)', color: '#FFFFFF', cursor: 'pointer', fontSize: 12.5, fontFamily: 'inherit', fontWeight: 500 }}>
      {label}
    </button>
  )
}
