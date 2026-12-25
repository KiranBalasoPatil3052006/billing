import { useCallback, useEffect, useState } from 'react'
import SupplierList from './SupplierList'
import SupplierDetailDrawer from './SupplierDetailDrawer'
import AddSupplierDrawer from './AddSupplierDrawer'
import type { Supplier } from '../../types/suppliers'
import { supplierService } from '../../services/supplierService'
import { getLicenseAccessPolicy } from '../../persistence/database'

interface Props {
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
  onDataChanged?: () => void
}

export default function SuppliersPage({ onAction, onDataChanged }: Props) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [viewSupplier, setViewSupplier] = useState<Supplier | null>(null)
  const [editSupplier, setEditSupplier] = useState<Supplier | null>(null)
  const [showAdd, setShowAdd] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const list = await supplierService.listSuppliers()
      setSuppliers(list)
      setViewSupplier(curr => (curr ? list.find(s => s.id === curr.id) ?? null : null))
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Unable to load suppliers.', 'error')
    }
  }, [onAction])

  useEffect(() => {
    void refresh()
  }, [])

  const checkWritable = async () => {
    try {
      const policy = await getLicenseAccessPolicy()
      if (policy.isLimitedAccess) {
        onAction(policy.restrictionReason || 'Limited access mode: renew or activate license to edit suppliers.', 'warning')
        return false
      }
      return true
    } catch {
      return true
    }
  }

  return (
    <div data-testid="suppliers-page" style={{ fontFamily: 'var(--font-sans)' }}>
      <SupplierList
        suppliers={suppliers}
        onView={setViewSupplier}
        onAdd={async () => {
          if (await checkWritable()) setShowAdd(true)
        }}
        onAction={onAction}
      />

      {viewSupplier && (
        <SupplierDetailDrawer
          supplier={viewSupplier}
          onClose={() => setViewSupplier(null)}
          onEdit={async s => {
            if (await checkWritable()) {
              setViewSupplier(null)
              setEditSupplier(s)
            }
          }}
          onSaveNotes={async (id, notes) => {
            try {
              await supplierService.updateSupplier(id, { notes })
              await refresh()
              onDataChanged?.()
              onAction('Notes saved successfully', 'success')
            } catch (err) {
              onAction(err instanceof Error ? err.message : 'Unable to save notes.', 'error')
            }
          }}
          onSetStatus={async (id, status) => {
            try {
              await supplierService.setStatus(id, status)
              await refresh()
              onDataChanged?.()
              onAction(`Supplier status updated to ${status}`, 'success')
            } catch (err) {
              onAction(err instanceof Error ? err.message : 'Unable to update status.', 'error')
            }
          }}
          onAction={onAction}
        />
      )}

      {(showAdd || editSupplier) && (
        <AddSupplierDrawer
          editSupplier={editSupplier ?? undefined}
          onClose={() => {
            setShowAdd(false)
            setEditSupplier(null)
          }}
          onError={msg => onAction(msg, 'error')}
          onSave={async (msg, form) => {
            if (!form) {
              setShowAdd(false)
              setEditSupplier(null)
              return
            }
            try {
              if (editSupplier) {
                await supplierService.updateSupplier(editSupplier.id, {
                  ...form,
                  creditLimit: Number(form.creditLimit) || 0,
                })
                await refresh()
                onDataChanged?.()
                setEditSupplier(null)
                onAction(`Supplier "${form.name}" updated`, 'success')
              } else {
                await supplierService.createSupplier({
                  ...form,
                  creditLimit: Number(form.creditLimit) || 0,
                })
                await refresh()
                onDataChanged?.()
                setShowAdd(false)
                onAction(msg, 'success')
              }
            } catch (error) {
              onAction(error instanceof Error ? error.message : 'Supplier could not be saved.', 'error')
            }
          }}
        />
      )}
    </div>
  )
}
