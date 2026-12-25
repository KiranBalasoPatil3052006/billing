import { useCallback, useEffect, useState } from 'react'
import type { StockItem } from '../../types/inventory'
import InventoryList from './InventoryList'
import ItemDetailDrawer from './ItemDetailDrawer'
import AddItemDrawer from './AddItemDrawer'
import StockAdjustDrawer from './StockAdjustDrawer'
import { ImportExcelModal } from './ImportExcelModal'
import { inventoryService } from '../../services/inventoryService'
import { getLicenseAccessPolicy } from '../../persistence/database'

interface Props {
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
  onDataChanged?: () => void
}

export default function InventoryPage({ onAction, onDataChanged }: Props) {
  const [viewItem, setViewItem] = useState<StockItem | null>(null)
  const [editItem, setEditItem] = useState<StockItem | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [showAdjust, setShowAdjust] = useState<StockItem | null>(null)
  const [items, setItems] = useState<StockItem[]>([])

  const refresh = useCallback(async () => {
    try {
      const list = await inventoryService.listProducts()
      setItems(list)
    } catch (error) {
      onAction(error instanceof Error ? error.message : 'Unable to load inventory.', 'error')
    }
  }, [onAction])

  useEffect(() => {
    void refresh()
  }, [])

  const checkWritable = async () => {
    try {
      const policy = await getLicenseAccessPolicy()
      if (policy.isLimitedAccess) {
        onAction(policy.restrictionReason || 'Limited access mode: renew or activate license to modify inventory.', 'warning')
        return false
      }
      return true
    } catch {
      return true
    }
  }

  return (
    <div data-testid="inventory-page" style={{ position: 'relative', height: '100%' }}>
      <InventoryList
        items={items}
        onViewItem={setViewItem}
        onEditItem={async item => {
          if (await checkWritable()) setEditItem(item)
        }}
        onAdjustItem={async item => {
          if (await checkWritable()) setShowAdjust(item)
        }}
        onAddItem={async () => {
          if (await checkWritable()) setShowAdd(true)
        }}
        onImportExcel={async () => {
          if (await checkWritable()) setShowImport(true)
        }}
        onAction={onAction}
      />

      {viewItem && (
        <ItemDetailDrawer
          item={viewItem}
          onClose={() => setViewItem(null)}
          onAdjust={async item => {
            if (await checkWritable()) {
              setViewItem(null)
              setShowAdjust(item)
            }
          }}
          onEdit={async item => {
            if (await checkWritable()) {
              setViewItem(null)
              setEditItem(item)
            }
          }}
          onUpdated={async updated => {
            await refresh()
            onDataChanged?.()
            setViewItem(updated)
          }}
          onAction={onAction}
        />
      )}

      {(showAdd || editItem) && (
        <AddItemDrawer
          editItem={editItem ?? undefined}
          onClose={() => {
            setShowAdd(false)
            setEditItem(null)
          }}
          onAction={onAction}
          onSave={async input => {
            try {
              if (editItem) {
                const { stock: _stock, ...changes } = input
                const updated = await inventoryService.updateProduct(editItem.id, changes)
                await refresh()
                onDataChanged?.()
                setEditItem(null)
                onAction(`${updated.name} updated`, 'success')
              } else {
                const item = await inventoryService.createProduct(input)
                await refresh()
                onDataChanged?.()
                setShowAdd(false)
                onAction(`${item.name} added to inventory`, 'success')
              }
            } catch (error) {
              onAction(error instanceof Error ? error.message : 'Unable to save product.', 'error')
            }
          }}
        />
      )}

      {showAdjust && (
        <StockAdjustDrawer
          item={showAdjust}
          onClose={() => setShowAdjust(null)}
          onAction={onAction}
          onAdjusted={async () => {
            await refresh()
            onDataChanged?.()
          }}
        />
      )}

      <ImportExcelModal
        isOpen={showImport}
        onClose={() => setShowImport(false)}
        onSuccess={async () => {
          await refresh()
          onDataChanged?.()
        }}
        onNotify={onAction}
      />
    </div>
  )
}
