import { useCallback, useEffect, useState } from 'react'
import InvoiceList from './InvoiceList'
import NewInvoiceDrawer from './NewInvoiceDrawer'
import InvoiceViewDrawer from './InvoiceViewDrawer'
import type { Invoice } from '../../types/billing'
import type { PaymentMode } from '../../domain/types'
import { billingService } from '../../services/billingService'
import { getLicenseAccessPolicy } from '../../persistence/database'

interface Props {
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
  onDataChanged?: () => void
}

export default function BillingPage({ onAction, onDataChanged }: Props) {
  const [showNew, setShowNew] = useState(false)
  const [viewInvoice, setViewInvoice] = useState<Invoice | null>(null)
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const list = await billingService.listInvoices()
      setInvoices(list)
    } catch (error) {
      onAction(error instanceof Error ? error.message : 'Unable to load invoices.', 'error')
    } finally {
      setLoading(false)
    }
  }, [onAction])

  useEffect(() => {
    void refresh()
  }, [])

  const openNewInvoice = async () => {
    try {
      const policy = await getLicenseAccessPolicy()
      if (policy.isLimitedAccess) {
        onAction(policy.restrictionReason || 'Limited access mode: renew or activate license to create invoices.', 'warning')
        return
      }
      setShowNew(true)
    } catch {
      setShowNew(true)
    }
  }

  return (
    <div data-testid="billing-page" style={{ display: 'flex', flexDirection: 'column', gap: 0, maxWidth: 1400, position: 'relative' }}>
      <InvoiceList
        loading={loading}
        onNewInvoice={() => void openNewInvoice()}
        invoices={invoices}
        onViewInvoice={setViewInvoice}
        onAction={onAction}
      />

      {showNew && (
        <NewInvoiceDrawer
          onClose={() => setShowNew(false)}
          onSave={async msg => {
            setShowNew(false)
            await refresh()
            onDataChanged?.()
            onAction(msg, 'success')
          }}
          onError={msg => onAction(msg, 'error')}
        />
      )}

      {viewInvoice && (
        <InvoiceViewDrawer
          invoice={viewInvoice}
          onClose={() => setViewInvoice(null)}
          onAction={onAction}
          onPayment={async (invoice, amount, mode) => {
            try {
              const payAmt = amount ?? invoice.balance
              const payMode = (mode ?? 'UPI') as PaymentMode
              await billingService.recordPayment(invoice.id, payAmt, payMode)
              await refresh()
              onDataChanged?.()
              setViewInvoice(await billingService.getInvoice(invoice.id))
              onAction(`Payment of ₹${payAmt.toLocaleString('en-IN')} recorded for ${invoice.id}`, 'success')
            } catch (error) {
              onAction(error instanceof Error ? error.message : 'Unable to record payment', 'error')
            }
          }}
          onCancelInvoice={async invoice => {
            try {
              const cancelled = await billingService.cancelInvoice(invoice.id)
              await refresh()
              onDataChanged?.()
              setViewInvoice(cancelled)
              onAction(`Invoice ${invoice.id} cancelled`, 'success')
            } catch (error) {
              onAction(error instanceof Error ? error.message : 'Unable to cancel invoice', 'error')
            }
          }}
        />
      )}
    </div>
  )
}
