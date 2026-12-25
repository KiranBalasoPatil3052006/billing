import { useEffect, useState } from 'react'
import type { Invoice } from '../../types/billing'
import StatusBadge from '../StatusBadge'
import { settingsService } from '../../services/settingsService'
import { roundMoney } from '../../domain/calculations'

interface Props {
  invoice: Invoice
  onClose: () => void
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
  onPayment?: (invoice: Invoice, amount?: number, mode?: string) => Promise<void> | void
  onCancelInvoice?: (invoice: Invoice) => Promise<void>
}

export default function InvoiceViewDrawer({ invoice: inv, onClose, onPayment, onCancelInvoice }: Props) {
  const [showCancelDialog, setShowCancelDialog] = useState(false)
  const [busy, setBusy] = useState(false)
  const [payAmount, setPayAmount] = useState(String(inv.balance || 0))
  const [payMode, setPayMode] = useState('UPI')
  const company = settingsService.getCompany()
  const taxSettings = settingsService.getTax()

  useEffect(() => {
    setPayAmount(String(inv.balance || 0))
  }, [inv.id, inv.balance])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showCancelDialog) setShowCancelDialog(false)
        else onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, showCancelDialog])

  const gstBreakdown = inv.items.reduce<Record<number, { taxable: number; gst: number }>>((acc, item) => {
    const pct = item.gstPct
    if (!acc[pct]) acc[pct] = { taxable: 0, gst: 0 }
    acc[pct].taxable = roundMoney(acc[pct].taxable + item.amount)
    acc[pct].gst = roundMoney(acc[pct].gst + (item.amount * pct) / 100)
    return acc
  }, {})

  const canCollect =
    (inv.status === 'pending' || inv.status === 'partial' || inv.status === 'overdue') && inv.balance > 0.009

  const handlePayment = async () => {
    if (!onPayment || busy) return
    const parsed = Number(payAmount)
    const finalAmt = Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, inv.balance) : inv.balance
    setBusy(true)
    try {
      await onPayment(inv, finalAmt, payMode)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 100 }} />
      <div
        role="dialog"
        aria-modal="true"
        data-testid="invoice-view-drawer"
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          bottom: 0,
          width: 700,
          background: '#FFFFFF',
          zIndex: 101,
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '-8px 0 32px rgba(0,0,0,0.12)',
        }}
      >
        {/* Drawer header */}
        <div
          style={{
            padding: '16px 24px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexShrink: 0,
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div>
              <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--foreground)' }}>{inv.id}</div>
              <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 1 }}>{inv.customer}</div>
            </div>
            <span data-testid={inv.status === 'cancelled' ? 'invoice-status-cancelled' : undefined}>
              <StatusBadge status={inv.status} />
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <ActionBtn label="Print" onClick={() => window.print()} />
            {canCollect && onPayment && (
              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                <input
                  aria-label="Payment amount"
                  type="number"
                  min="0.01"
                  max={inv.balance}
                  step="0.01"
                  value={payAmount}
                  onChange={e => setPayAmount(e.target.value)}
                  style={{ width: 92, height: 32, padding: '0 8px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12.5, textAlign: 'right' }}
                />
                <select
                  aria-label="Payment mode"
                  value={payMode}
                  onChange={e => setPayMode(e.target.value)}
                  style={{ height: 32, padding: '0 6px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }}
                >
                  {['UPI', 'Cash', 'NEFT', 'RTGS', 'Cheque', 'Card'].map(m => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
                <ActionBtn
                  testId="invoice-collect-payment"
                  label={busy ? 'Saving…' : ' Collect Payment'}
                  disabled={busy}
                  onClick={() => void handlePayment()}
                  accent
                />
              </div>
            )}
            {inv.status !== 'cancelled' && onCancelInvoice && (
              <ActionBtn testId="invoice-cancel-action" label="Cancel Invoice" disabled={busy} onClick={() => setShowCancelDialog(true)} />
            )}
            <button
              aria-label="Close invoice drawer"
              onClick={onClose}
              style={{
                width: 32,
                height: 32,
                borderRadius: 6,
                border: '1px solid var(--border)',
                background: 'transparent',
                cursor: 'pointer',
                fontSize: 17,
                color: 'var(--muted-foreground)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              ×
            </button>
          </div>
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
          <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden', background: '#FFFFFF' }}>
            {/* Invoice header */}
            <div
              style={{
                background: 'var(--primary)',
                color: '#FFFFFF',
                padding: '24px 28px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
              }}
            >
              <div>
                <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>
                  {(company.name || 'Murali Traders').toUpperCase()}
                </div>
                <div style={{ fontSize: 11, opacity: 0.85, marginTop: 2, fontWeight: 600 }}>
                  {company.businessType || 'Pipes & Tubes Trading'}
                </div>
                <div style={{ marginTop: 14, fontSize: 12, opacity: 0.85, lineHeight: 1.6 }}>
                  {company.address && <div>{company.address}</div>}
                  {(company.city || company.state || company.pincode) && (
                    <div>{[company.city, company.state, company.pincode].filter(Boolean).join(', ')}</div>
                  )}
                  {(company.gstin || taxSettings.gstin) && <div>GSTIN: {company.gstin || taxSettings.gstin}</div>}
                  {company.phone && <div>Phone: {company.phone}</div>}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 22, fontWeight: 700 }}>TAX INVOICE</div>
                <div style={{ marginTop: 12, fontSize: 12, opacity: 0.85, lineHeight: 1.8 }}>
                  <div style={{ display: 'flex', gap: 16, justifyContent: 'flex-end' }}>
                    <div style={{ opacity: 0.7 }}>Invoice No.</div>
                    <div style={{ fontWeight: 600 }}>{inv.id}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 16, justifyContent: 'flex-end' }}>
                    <div style={{ opacity: 0.7 }}>Date</div>
                    <div style={{ fontWeight: 600 }}>{inv.date}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 16, justifyContent: 'flex-end' }}>
                    <div style={{ opacity: 0.7 }}>Due Date</div>
                    <div style={{ fontWeight: 600 }}>{inv.dueDate || inv.date}</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bill To */}
            <div style={{ padding: '16px 28px', borderBottom: '1px solid var(--border)', background: '#F6F8FA' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                Bill To
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--foreground)' }}>{inv.customer}</div>
              <div style={{ fontSize: 12.5, color: 'var(--muted-foreground)', marginTop: 3, lineHeight: 1.5 }}>
                {inv.address && <div>{inv.address}</div>}
                {inv.phone && <div>Phone: {inv.phone}</div>}
                {inv.gstin && <div>GSTIN: {inv.gstin}</div>}
              </div>
            </div>

            {/* Items table */}
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--background)' }}>
                  {['#', 'Description', 'Qty', 'Unit', 'Rate (₹)', 'GST %', 'Amount (₹)'].map(h => (
                    <th
                      key={h}
                      style={{
                        padding: '9px 14px',
                        textAlign: h === '#' || h === 'Qty' || h === 'GST %' ? 'center' : h === 'Rate (₹)' || h === 'Amount (₹)' ? 'right' : 'left',
                        fontSize: 11.5,
                        fontWeight: 600,
                        color: 'var(--muted-foreground)',
                        borderBottom: '1px solid var(--border)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.03em',
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {inv.items.map((item, i) => (
                  <tr key={item.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '11px 14px', textAlign: 'center', fontSize: 12, color: 'var(--muted-foreground)' }}>{i + 1}</td>
                    <td style={{ padding: '11px 14px', fontSize: 13, color: 'var(--foreground)', fontWeight: 500 }}>{item.description}</td>
                    <td style={{ padding: '11px 14px', textAlign: 'center', fontSize: 13, fontWeight: 600, color: 'var(--foreground)' }}>{item.qty}</td>
                    <td style={{ padding: '11px 14px', fontSize: 12.5, color: 'var(--muted-foreground)' }}>{item.unit}</td>
                    <td style={{ padding: '11px 14px', textAlign: 'right', fontSize: 13, color: 'var(--foreground)' }}>₹{item.rate.toLocaleString('en-IN')}</td>
                    <td style={{ padding: '11px 14px', textAlign: 'center' }}>
                      <span style={{ background: '#EEF4FB', color: '#1D5FA7', borderRadius: 4, padding: '2px 8px', fontSize: 12, fontWeight: 600 }}>{item.gstPct}%</span>
                    </td>
                    <td style={{ padding: '11px 14px', textAlign: 'right', fontSize: 13, fontWeight: 600, color: 'var(--foreground)' }}>₹{item.amount.toLocaleString('en-IN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals & GST */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', borderTop: '2px solid var(--border)' }}>
              <div style={{ padding: '16px 20px', borderRight: '1px solid var(--border)' }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 10 }}>
                  GST Summary
                </div>
                <table style={{ width: '100%', fontSize: 12.5, borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      {['Tax Rate', 'Taxable Amt', 'CGST', 'SGST', 'Total GST'].map(h => (
                        <th key={h} style={{ textAlign: 'right', color: 'var(--muted-foreground)', fontWeight: 500, paddingBottom: 6, fontSize: 11 }}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(gstBreakdown).map(([pct, vals]) => {
                      const cgst = roundMoney(vals.gst / 2)
                      const sgst = roundMoney(vals.gst - cgst)
                      return (
                        <tr key={pct}>
                          <td style={{ paddingRight: 8, color: 'var(--foreground)', fontWeight: 600, textAlign: 'right' }}>{pct}%</td>
                          <td style={{ paddingRight: 8, color: 'var(--foreground)', textAlign: 'right' }}>₹{vals.taxable.toLocaleString('en-IN')}</td>
                          <td style={{ paddingRight: 8, color: 'var(--foreground)', textAlign: 'right' }}>₹{cgst.toLocaleString('en-IN')}</td>
                          <td style={{ paddingRight: 8, color: 'var(--foreground)', textAlign: 'right' }}>₹{sgst.toLocaleString('en-IN')}</td>
                          <td style={{ color: 'var(--foreground)', fontWeight: 600, textAlign: 'right' }}>₹{vals.gst.toLocaleString('en-IN')}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div style={{ padding: '16px 24px' }}>
                {[
                  { label: 'Subtotal', value: `₹${inv.subtotal.toLocaleString('en-IN')}` },
                  { label: 'GST', value: `+ ₹${inv.gstAmount.toLocaleString('en-IN')}` },
                  { label: 'Discount', value: inv.discount > 0 ? `− ₹${inv.discount.toLocaleString('en-IN')}` : '—' },
                ].map(r => (
                  <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 13 }}>
                    <span style={{ color: 'var(--muted-foreground)' }}>{r.label}</span>
                    <span style={{ color: 'var(--foreground)' }}>{r.value}</span>
                  </div>
                ))}
                <div style={{ borderTop: '2px solid var(--border)', marginTop: 8, paddingTop: 10, display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--foreground)' }}>Total</span>
                  <span style={{ fontSize: 17, fontWeight: 800, color: 'var(--primary)' }}>₹{inv.total.toLocaleString('en-IN')}</span>
                </div>
                {inv.paid > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 13 }}>
                    <span style={{ color: 'var(--success)' }}>Paid</span>
                    <span style={{ color: 'var(--success)', fontWeight: 600 }}>₹{inv.paid.toLocaleString('en-IN')}</span>
                  </div>
                )}
                {inv.balance > 0 && inv.status !== 'cancelled' && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontSize: 14, fontWeight: 700 }}>
                    <span style={{ color: 'var(--danger)' }}>Balance Due</span>
                    <span style={{ color: 'var(--danger)' }}>₹{inv.balance.toLocaleString('en-IN')}</span>
                  </div>
                )}
              </div>
            </div>

            {inv.notes && (
              <div style={{ padding: '14px 24px', borderTop: '1px solid var(--border)', background: '#F6F8FA', fontSize: 12.5, color: 'var(--muted-foreground)' }}>
                <strong style={{ color: 'var(--foreground)' }}>Notes: </strong>
                {inv.notes}
              </div>
            )}
          </div>
        </div>
      </div>

      {showCancelDialog && (
        <div
          data-testid="invoice-cancel-dialog"
          role="dialog"
          aria-modal="true"
          style={{ position: 'fixed', inset: 0, zIndex: 110, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.2)' }}
        >
          <div style={{ width: 420, background: '#FFFFFF', borderRadius: 10, border: '1px solid var(--border)', boxShadow: '0 8px 32px rgba(0,0,0,0.18)', padding: 24 }}>
            <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--foreground)' }}>Cancel invoice?</div>
            <div style={{ marginTop: 8, fontSize: 13, lineHeight: 1.5, color: 'var(--muted-foreground)' }}>
              This will cancel {inv.id} and reverse its stock and accounting effects.
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
              <ActionBtn label="Keep Invoice" onClick={() => setShowCancelDialog(false)} />
              <ActionBtn
                testId="invoice-cancel-confirm"
                label="Confirm Cancellation"
                disabled={busy}
                onClick={async () => {
                  setShowCancelDialog(false)
                  setBusy(true)
                  try {
                    await onCancelInvoice?.(inv)
                  } finally {
                    setBusy(false)
                  }
                }}
                accent
              />
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function ActionBtn({
  label,
  onClick,
  accent,
  disabled,
  testId,
}: {
  label: string
  onClick: () => void
  accent?: boolean
  disabled?: boolean
  testId?: string
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      style={{
        padding: '7px 14px',
        borderRadius: 6,
        border: accent ? 'none' : '1px solid var(--border)',
        background: accent ? 'var(--accent)' : 'transparent',
        color: accent ? '#FFFFFF' : 'var(--secondary-foreground)',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.6 : 1,
        fontSize: 13,
        fontFamily: 'inherit',
        fontWeight: 500,
      }}
      onMouseEnter={e => {
        if (!disabled) e.currentTarget.style.opacity = '0.85'
      }}
      onMouseLeave={e => {
        if (!disabled) e.currentTarget.style.opacity = '1'
      }}
    >
      {label}
    </button>
  )
}
