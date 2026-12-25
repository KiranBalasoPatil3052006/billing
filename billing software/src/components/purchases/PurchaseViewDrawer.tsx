import { useEffect, useState } from 'react'
import type { PurchaseOrder } from '../../types/purchases'
import { settingsService } from '../../services/settingsService'
import { roundMoney } from '../../domain/calculations'

const STATUS_CONFIG: Record<string, { label: string; bg: string; color: string }> = {
  received: { label: 'Received', bg: '#E8EDF2', color: '#0F2A44' },
  pending: { label: 'Pending', bg: '#EEF4FB', color: '#0F2A44' },
  partial: { label: 'Partial', bg: '#EEF4FB', color: '#1D5FA7' },
  cancelled: { label: 'Cancelled', bg: '#F1F5F9', color: '#64748B' },
}

interface Props {
  order: PurchaseOrder
  onClose: () => void
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
  onConfirm?: (order: PurchaseOrder) => Promise<void> | void
  onPayment?: (order: PurchaseOrder, amount?: number, mode?: string) => Promise<void> | void
  onCancelPurchase?: (order: PurchaseOrder) => Promise<void> | void
}

export default function PurchaseViewDrawer({ order: po, onClose, onConfirm, onPayment, onCancelPurchase }: Props) {
  const [showCancelDialog, setShowCancelDialog] = useState(false)
  const [busy, setBusy] = useState(false)
  const [payAmount, setPayAmount] = useState(String(po.balance || 0))
  const [payMode, setPayMode] = useState('NEFT')
  const company = settingsService.getCompany()
  const taxSettings = settingsService.getTax()
  const sc = STATUS_CONFIG[po.status] ?? { label: po.status, bg: '#F1F5F9', color: '#475569' }

  useEffect(() => {
    setPayAmount(String(po.balance || 0))
  }, [po.id, po.balance])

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

  const gstBreakdown = po.items.reduce<Record<number, { taxable: number; gst: number }>>((acc, item) => {
    const pct = item.gstPct
    if (!acc[pct]) acc[pct] = { taxable: 0, gst: 0 }
    acc[pct].taxable = roundMoney(acc[pct].taxable + item.amount)
    acc[pct].gst = roundMoney(acc[pct].gst + (item.amount * pct) / 100)
    return acc
  }, {})

  const canPay = po.lifecycle === 'CONFIRMED' && po.balance > 0.009 && po.status !== 'cancelled'

  const handlePay = async () => {
    if (!onPayment || busy) return
    const parsed = Number(payAmount)
    const finalAmt = Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, po.balance) : po.balance
    setBusy(true)
    try {
      await onPayment(po, finalAmt, payMode)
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
        data-testid="purchase-view-drawer"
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
        {/* Header */}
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
              <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--foreground)' }}>{po.id}</div>
              <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 1 }}>{po.supplier}</div>
            </div>
            <span
              data-testid={po.status === 'cancelled' ? 'purchase-status-cancelled' : undefined}
              style={{ display: 'inline-block', padding: '3px 12px', borderRadius: 20, fontSize: 12, fontWeight: 600, background: sc.bg, color: sc.color }}
            >
              {sc.label}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <ActionBtn label="Print" onClick={() => window.print()} />
            {po.lifecycle !== 'CONFIRMED' && po.status !== 'cancelled' && onConfirm && (
              <ActionBtn
                testId="purchase-confirm"
                label={busy ? 'Saving…' : '✔ Mark as Received'}
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  try {
                    await onConfirm(po)
                  } finally {
                    setBusy(false)
                  }
                }}
              />
            )}
            {canPay && onPayment && (
              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                <input
                  aria-label="Payment amount"
                  type="number"
                  min="0.01"
                  max={po.balance}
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
                  {['NEFT', 'RTGS', 'UPI', 'Cash', 'Cheque'].map(m => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
                <ActionBtn testId="purchase-payment-action" label={busy ? 'Saving…' : ' Pay Now'} disabled={busy} onClick={() => void handlePay()} accent />
              </div>
            )}
            {po.status !== 'cancelled' && po.lifecycle === 'CONFIRMED' && onCancelPurchase && (
              <ActionBtn testId="purchase-cancel-action" label="Cancel Purchase" disabled={busy} onClick={() => setShowCancelDialog(true)} />
            )}
            <button
              aria-label="Close purchase drawer"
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
            <div style={{ background: 'var(--primary)', color: '#FFFFFF', padding: '24px 28px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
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
                <div style={{ fontSize: 22, fontWeight: 700 }}>PURCHASE ORDER</div>
                <div style={{ marginTop: 12, fontSize: 12, opacity: 0.85, lineHeight: 1.8 }}>
                  <div style={{ display: 'flex', gap: 16, justifyContent: 'flex-end' }}>
                    <div style={{ opacity: 0.7 }}>PO Number</div>
                    <div style={{ fontWeight: 600 }}>{po.id}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 16, justifyContent: 'flex-end' }}>
                    <div style={{ opacity: 0.7 }}>Date</div>
                    <div style={{ fontWeight: 600 }}>{po.date}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 16, justifyContent: 'flex-end' }}>
                    <div style={{ opacity: 0.7 }}>Expected By</div>
                    <div style={{ fontWeight: 600 }}>{po.expectedDate || '—'}</div>
                  </div>
                </div>
              </div>
            </div>

            <div style={{ padding: '16px 28px', borderBottom: '1px solid var(--border)', background: '#F6F8FA' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                Supplier
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--foreground)' }}>{po.supplier}</div>
              <div style={{ fontSize: 12.5, color: 'var(--muted-foreground)', marginTop: 3, lineHeight: 1.5 }}>
                {po.phone && <div>Phone: {po.phone}</div>}
                {po.supplierGstin && <div>GSTIN: {po.supplierGstin}</div>}
                {po.paymentMode && po.paymentMode !== '—' && <div>Payment Mode: {po.paymentMode}</div>}
              </div>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--background)' }}>
                  {['Sl#', 'Item', 'Qty', 'Unit', 'Rate (₹)', 'GST %', 'Amount (₹)'].map(h => (
                    <th
                      key={h}
                      style={{
                        padding: '9px 14px',
                        textAlign: h === 'Sl#' || h === 'Qty' || h === 'GST %' ? 'center' : h === 'Rate (₹)' || h === 'Amount (₹)' ? 'right' : 'left',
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
                {po.items.map((item, i) => (
                  <tr key={item.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '11px 14px', textAlign: 'center', fontSize: 12, color: 'var(--muted-foreground)' }}>{i + 1}</td>
                    <td style={{ padding: '11px 14px', fontSize: 13, color: 'var(--foreground)', fontWeight: 500 }}>{item.name}</td>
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
                  { label: 'Subtotal', value: `₹${po.subtotal.toLocaleString('en-IN')}` },
                  { label: 'GST', value: `+ ₹${po.gstAmount.toLocaleString('en-IN')}` },
                  { label: 'Discount', value: po.discount > 0 ? `− ₹${po.discount.toLocaleString('en-IN')}` : '—' },
                ].map(r => (
                  <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 13 }}>
                    <span style={{ color: 'var(--muted-foreground)' }}>{r.label}</span>
                    <span style={{ color: 'var(--foreground)' }}>{r.value}</span>
                  </div>
                ))}
                <div style={{ borderTop: '2px solid var(--border)', marginTop: 8, paddingTop: 10, display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--foreground)' }}>Total</span>
                  <span style={{ fontSize: 17, fontWeight: 800, color: 'var(--primary)' }}>₹{po.total.toLocaleString('en-IN')}</span>
                </div>
                {po.paid > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 13 }}>
                    <span style={{ color: 'var(--success)' }}>Paid</span>
                    <span style={{ color: 'var(--success)', fontWeight: 600 }}>₹{po.paid.toLocaleString('en-IN')}</span>
                  </div>
                )}
                {po.balance > 0 && po.status !== 'cancelled' && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontSize: 14, fontWeight: 700 }}>
                    <span style={{ color: 'var(--danger)' }}>Balance Payable</span>
                    <span style={{ color: 'var(--danger)' }}>₹{po.balance.toLocaleString('en-IN')}</span>
                  </div>
                )}
              </div>
            </div>

            {po.notes && (
              <div style={{ padding: '14px 24px', borderTop: '1px solid var(--border)', background: '#F6F8FA', fontSize: 12.5, color: 'var(--muted-foreground)' }}>
                <strong style={{ color: 'var(--foreground)' }}>Notes: </strong>
                {po.notes}
              </div>
            )}
          </div>
        </div>
      </div>

      {showCancelDialog && (
        <div
          data-testid="purchase-cancel-dialog"
          role="dialog"
          aria-modal="true"
          style={{ position: 'fixed', inset: 0, zIndex: 110, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.2)' }}
        >
          <div style={{ width: 420, background: '#FFFFFF', borderRadius: 10, padding: 24, boxShadow: '0 12px 36px rgba(0,0,0,0.18)' }}>
            <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--foreground)' }}>Cancel purchase?</div>
            <div style={{ marginTop: 8, fontSize: 13, lineHeight: 1.5, color: 'var(--muted-foreground)' }}>
              This will cancel {po.id} and reverse its stock and accounting effects.
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
              <ActionBtn testId="purchase-cancel-keep" label="Keep Purchase" onClick={() => setShowCancelDialog(false)} />
              <ActionBtn
                testId="purchase-cancel-confirm"
                label="Confirm Cancellation"
                disabled={busy}
                onClick={async () => {
                  setShowCancelDialog(false)
                  setBusy(true)
                  try {
                    await onCancelPurchase?.(po)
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
      data-testid={testId}
      onClick={onClick}
      disabled={disabled}
      style={{
        padding: '7px 14px',
        borderRadius: 6,
        border: accent ? 'none' : '1px solid var(--border)',
        background: accent ? 'var(--accent)' : 'transparent',
        color: accent ? '#FFFFFF' : 'var(--foreground)',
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
