import { useCallback, useEffect, useState } from 'react'
import PurchaseList from './PurchaseList'
import PurchaseViewDrawer from './PurchaseViewDrawer'
import NewPurchaseDrawer from './NewPurchaseDrawer'
import type { PurchaseOrder } from '../../types/purchases'
import { purchaseService } from '../../services/purchaseService'
import { getLicenseAccessPolicy } from '../../persistence/database'

interface Props {
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
  onDataChanged?: () => void
}

export default function PurchasesPage({ onAction, onDataChanged }: Props) {
  const [viewOrder, setViewOrder] = useState<PurchaseOrder | null>(null)
  const [showNew, setShowNew] = useState(false)
  const [orders, setOrders] = useState<PurchaseOrder[]>([])

  const refresh = useCallback(() => {
    purchaseService
      .listPurchases()
      .then(setOrders)
      .catch(error => onAction(error instanceof Error ? error.message : 'Unable to load purchases.', 'error'))
  }, [onAction])

  useEffect(refresh, [])

  const openNewPO = async () => {
    try {
      const policy = await getLicenseAccessPolicy()
      if (policy.isLimitedAccess) {
        onAction(policy.restrictionReason || 'Limited access mode: renew or activate license to create purchases.', 'warning')
        return
      }
      setShowNew(true)
    } catch {
      setShowNew(true)
    }
  }

  return (
    <div data-testid="purchases-page" style={{ padding: '0', fontFamily: 'var(--font-sans)' }}>
      <PurchaseList
        purchases={orders}
        onView={setViewOrder}
        onNewPO={() => void openNewPO()}
        onAction={onAction}
      />

      {viewOrder && (
        <PurchaseViewDrawer
          order={viewOrder}
          onClose={() => setViewOrder(null)}
          onAction={onAction}
          onConfirm={async order => {
            try {
              await purchaseService.confirmPurchase(order.id)
              refresh()
              onDataChanged?.()
              setViewOrder(await purchaseService.getPurchase(order.id))
              onAction(`${order.id} marked as received`, 'success')
            } catch (error) {
              onAction(error instanceof Error ? error.message : 'Unable to confirm purchase', 'error')
            }
          }}
          onPayment={async (order, amount, mode) => {
            try {
              const payAmt = amount ?? order.balance
              const payMode = mode ?? 'NEFT'
              await purchaseService.recordPayment(order.id, payAmt, payMode)
              refresh()
              onDataChanged?.()
              setViewOrder(await purchaseService.getPurchase(order.id))
              onAction(`Payment of ₹${payAmt.toLocaleString('en-IN')} recorded for ${order.id}`, 'success')
            } catch (error) {
              onAction(error instanceof Error ? error.message : 'Unable to record payment', 'error')
            }
          }}
          onCancelPurchase={async order => {
            try {
              const cancelled = await purchaseService.cancelPurchase(order.id)
              refresh()
              onDataChanged?.()
              setViewOrder(cancelled)
              onAction(`Purchase ${order.id} cancelled`, 'success')
            } catch (error) {
              onAction(error instanceof Error ? error.message : 'Unable to cancel purchase', 'error')
            }
          }}
        />
      )}

      {showNew && (
        <NewPurchaseDrawer
          onClose={() => setShowNew(false)}
          onSave={(msg, type = 'success') => {
            if (type === 'success') {
              setShowNew(false)
              refresh()
              onDataChanged?.()
            }
            onAction(msg, type)
          }}
        />
      )}
    </div>
  )
}
