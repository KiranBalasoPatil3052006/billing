import { useEffect, useState } from 'react'
import NewInvoiceDrawer from '../billing/NewInvoiceDrawer'
import AddCustomerDrawer from '../customers/AddCustomerDrawer'
import NewPurchaseDrawer from '../purchases/NewPurchaseDrawer'
import StockAdjustDrawer from '../inventory/StockAdjustDrawer'
import { customerService } from '../../services/customerService'
import { inventoryService } from '../../services/inventoryService'
import type { StockItem } from '../../types/inventory'
import { DialogShell } from './OverlayShells'
import PrintReportsDialog from './PrintReportsDialog'
import ReceivePaymentDialog from './ReceivePaymentDialog'
import { C, ghostBtn, inputStyle, labelStyle, primaryBtn, type ActionCallback } from './quickActionStyles'

interface Props {
  activeAction: string | null
  onClose: () => void
  onAction: ActionCallback
  onSaved?: () => void
}

function StockAdjustmentPicker({
  onClose,
  onAction,
  onSaved,
}: {
  onClose: () => void
  onAction: ActionCallback
  onSaved?: () => void
}) {
  const [items, setItems] = useState<StockItem[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [chosen, setChosen] = useState<StockItem | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    inventoryService
      .listProducts()
      .then(list => setItems(list))
      .catch(err => onAction(err instanceof Error ? err.message : 'Unable to load products.', 'error'))
      .finally(() => setLoading(false))
  }, [onAction])

  if (chosen) {
    return (
      <StockAdjustDrawer
        item={chosen}
        onClose={onClose}
        onAction={onAction}
        onAdjusted={() => {
          onSaved?.()
          onClose()
        }}
      />
    )
  }

  return (
    <DialogShell
      width={440}
      title="Stock Adjustment"
      onClose={onClose}
      footer={
        <>
          <button
            style={primaryBtn}
            disabled={!selectedId}
            onClick={() => {
              const found = items.find(i => i.id === selectedId)
              if (found) setChosen(found)
            }}
          >
            Continue
          </button>
          <button style={ghostBtn} onClick={onClose}>
            Cancel
          </button>
        </>
      }
    >
      {loading ? (
        <div style={{ padding: 20, textAlign: 'center', color: C.mutedFg, fontSize: 13 }}>Loading inventory…</div>
      ) : items.length === 0 ? (
        <div style={{ padding: 20, textAlign: 'center', color: C.mutedFg, fontSize: 13 }}>
          No inventory items yet. Add products in Inventory first.
        </div>
      ) : (
        <div>
          <label htmlFor="sa-item" style={labelStyle}>Select Product to Adjust</label>
          <select id="sa-item" style={inputStyle} value={selectedId} onChange={e => setSelectedId(e.target.value)}>
            <option value="">— Select Product —</option>
            {items.map(i => (
              <option key={i.id} value={i.id}>
                {i.sku} · {i.name} (Stock: {i.stock} {i.unit})
              </option>
            ))}
          </select>
        </div>
      )}
    </DialogShell>
  )
}

export default function QuickActionModals({ activeAction, onClose, onAction, onSaved }: Props) {
  if (!activeAction) return null

  switch (activeAction) {
    case 'new-invoice':
      return (
        <NewInvoiceDrawer
          onClose={onClose}
          onError={msg => onAction(msg, 'error')}
          onSave={msg => {
            onAction(msg, 'success')
            onSaved?.()
            onClose()
          }}
        />
      )
    case 'new-customer':
      return (
        <AddCustomerDrawer
          onClose={onClose}
          onError={msg => onAction(msg, 'error')}
          onSave={async (msg, form) => {
            if (!form) {
              onClose()
              return
            }
            try {
              await customerService.createCustomer({
                ...form,
                creditLimit: Number(form.creditLimit) || 0,
              })
              onAction(msg, 'success')
              onSaved?.()
              onClose()
            } catch (err) {
              onAction(err instanceof Error ? err.message : 'Unable to save customer.', 'error')
            }
          }}
        />
      )
    case 'receive-payment':
      return <ReceivePaymentDialog onClose={onClose} onAction={onAction} onSaved={onSaved} />
    case 'purchase-entry':
      return (
        <NewPurchaseDrawer
          onClose={onClose}
          onSave={(msg, type = 'success') => {
            onAction(msg, type)
            if (type === 'success') {
              onSaved?.()
              onClose()
            }
          }}
        />
      )
    case 'stock-adjustment':
      return <StockAdjustmentPicker onClose={onClose} onAction={onAction} onSaved={onSaved} />
    case 'print-reports':
      return <PrintReportsDialog onClose={onClose} onAction={onAction} />
    default:
      return null
  }
}
