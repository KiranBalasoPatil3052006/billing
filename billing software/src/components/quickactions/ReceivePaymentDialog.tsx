import { useEffect, useState } from 'react'
import { billingService } from '../../services/billingService'
import type { Invoice } from '../../types/billing'
import type { PaymentMode } from '../../domain/types'
import { roundMoney } from '../../domain/calculations'
import { localDateISO } from '../../shared/validation'
import { DialogShell } from './OverlayShells'
import { C, fieldWrap, ghostBtn, inputStyle, labelStyle, primaryBtn, type ActionCallback } from './quickActionStyles'

export default function ReceivePaymentDialog({
  onClose,
  onAction,
  onSaved,
}: {
  onClose: () => void
  onAction: ActionCallback
  onSaved?: () => void
}) {
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState('')
  const [amount, setAmount] = useState('')
  const [mode, setMode] = useState<PaymentMode>('Cash')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    billingService
      .listInvoices()
      .then(list => {
        if (cancelled) return
        const unpaid = list.filter(i => i.status !== 'cancelled' && i.status !== 'draft' && i.balance > 0.009)
        setInvoices(unpaid)
      })
      .catch(err => {
        if (!cancelled) onAction(err instanceof Error ? err.message : 'Unable to load unpaid invoices.', 'error')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [onAction])

  const selectedInvoice = invoices.find(i => i.id === selectedId) ?? null
  const outstanding = selectedInvoice ? roundMoney(selectedInvoice.balance) : 0
  const paid = roundMoney(parseFloat(amount) || 0)
  const after = Math.max(0, roundMoney(outstanding - paid))

  const handleConfirm = async () => {
    if (saving) return
    if (!selectedInvoice) {
      onAction('Please select an unpaid invoice.', 'warning')
      return
    }
    if (!Number.isFinite(paid) || paid <= 0) {
      onAction('Payment amount must be greater than zero.', 'warning')
      return
    }
    if (paid > outstanding + 0.01) {
      onAction(`Payment cannot exceed outstanding balance of ₹${outstanding.toLocaleString('en-IN')}.`, 'warning')
      return
    }
    setSaving(true)
    try {
      await billingService.recordPayment(selectedInvoice.id, paid, mode)
      onAction(
        `Payment of ₹${paid.toLocaleString('en-IN')} recorded against ${selectedInvoice.id} (${selectedInvoice.customer}).`,
        'success'
      )
      onSaved?.()
      onClose()
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Failed to record payment.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <DialogShell
      width={500}
      title="Receive Payment"
      onClose={() => { if (!saving) onClose() }}
      footer={
        <>
          <button style={{ ...primaryBtn, opacity: saving ? 0.6 : 1 }} disabled={saving || loading || invoices.length === 0} onClick={handleConfirm}>
            {saving ? 'Saving…' : 'Confirm Receipt'}
          </button>
          <button style={ghostBtn} disabled={saving} onClick={onClose}>
            Cancel
          </button>
        </>
      }
    >
      {loading ? (
        <div style={{ padding: 24, textAlign: 'center', color: C.mutedFg, fontSize: 13 }}>Loading unpaid invoices…</div>
      ) : invoices.length === 0 ? (
        <div style={{ padding: 24, textAlign: 'center', color: C.mutedFg, fontSize: 13 }}>
          All confirmed invoices are fully paid. No pending payments to receive.
        </div>
      ) : (
        <>
          <div style={fieldWrap}>
            <label htmlFor="rp-invoice" style={labelStyle}>Unpaid Invoice *</label>
            <select
              id="rp-invoice"
              style={inputStyle}
              value={selectedId}
              onChange={e => {
                const inv = invoices.find(i => i.id === e.target.value)
                setSelectedId(e.target.value)
                setAmount(inv ? String(roundMoney(inv.balance)) : '')
              }}
            >
              <option value="">— Select Invoice —</option>
              {invoices.map(inv => (
                <option key={inv.id} value={inv.id}>
                  {inv.id} · {inv.customer} — ₹{roundMoney(inv.balance).toLocaleString('en-IN')} due
                </option>
              ))}
            </select>
          </div>

          {selectedInvoice && (
            <div
              style={{
                background: '#EEF4FB',
                border: '1px solid #BDD4EE',
                borderRadius: 8,
                padding: '12px 16px',
                marginBottom: 14,
                display: 'flex',
                gap: 10,
                alignItems: 'center',
                flexWrap: 'wrap',
                fontSize: 13,
              }}
            >
              <span style={{ color: C.mutedFg }}>Outstanding:</span>
              <span style={{ fontWeight: 700, color: C.danger }}>₹{outstanding.toLocaleString('en-IN')}</span>
              <span style={{ color: C.mutedFg, margin: '0 4px' }}>→</span>
              <span style={{ color: C.mutedFg }}>After Payment:</span>
              <span style={{ fontWeight: 700, color: after === 0 ? C.success : C.warning }}>
                ₹{after.toLocaleString('en-IN')}
              </span>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' }}>
            <div style={fieldWrap}>
              <label htmlFor="rp-amount" style={labelStyle}>Amount to Receive (₹) *</label>
              <input
                id="rp-amount"
                type="number"
                min="0"
                step="0.01"
                style={inputStyle}
                placeholder="0"
                value={amount}
                onChange={e => setAmount(e.target.value)}
              />
            </div>
            <div style={fieldWrap}>
              <label htmlFor="rp-date" style={labelStyle}>Payment Date</label>
              <input id="rp-date" type="date" style={{ ...inputStyle, background: '#F6F8FA', color: C.mutedFg }} value={localDateISO()} readOnly />
            </div>
          </div>

          <div style={fieldWrap}>
            <label style={labelStyle}>Payment Mode</label>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {(['Cash', 'UPI', 'NEFT', 'RTGS', 'Cheque', 'Card'] as PaymentMode[]).map(m => (
                <label
                  key={m}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 13,
                    cursor: 'pointer',
                    color: '#334155',
                    padding: '6px 12px',
                    border: `1px solid ${mode === m ? C.accent : C.border}`,
                    borderRadius: 6,
                    background: mode === m ? '#EEF4FB' : '#FFFFFF',
                  }}
                >
                  <input type="radio" checked={mode === m} onChange={() => setMode(m)} style={{ accentColor: C.primary }} />
                  {m}
                </label>
              ))}
            </div>
          </div>
        </>
      )}
    </DialogShell>
  )
}
