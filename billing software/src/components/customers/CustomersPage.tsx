import { useCallback, useEffect, useState } from 'react'
import CustomerList from './CustomerList'
import CustomerDetailDrawer from './CustomerDetailDrawer'
import AddCustomerDrawer from './AddCustomerDrawer'
import type { Customer } from '../../types/customers'
import { customerService } from '../../services/customerService'
import { getLicenseAccessPolicy } from '../../persistence/database'

interface Props {
  onAction: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void
  onDataChanged?: () => void
}

export default function CustomersPage({ onAction, onDataChanged }: Props) {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [viewCustomer, setViewCustomer] = useState<Customer | null>(null)
  const [editCustomer, setEditCustomer] = useState<Customer | null>(null)
  const [showAdd, setShowAdd] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const list = await customerService.listCustomers()
      setCustomers(list)
      setViewCustomer(curr => (curr ? list.find(c => c.id === curr.id) ?? null : null))
    } catch (err) {
      onAction(err instanceof Error ? err.message : 'Unable to load customers.', 'error')
    }
  }, [onAction])

  useEffect(() => {
    void refresh()
  }, [])

  const checkWritable = async () => {
    try {
      const policy = await getLicenseAccessPolicy()
      if (policy.isLimitedAccess) {
        onAction(policy.restrictionReason || 'Limited access mode: renew or activate license to edit customers.', 'warning')
        return false
      }
      return true
    } catch {
      return true
    }
  }

  return (
    <div data-testid="customers-page" style={{ maxWidth: 1400 }}>
      <CustomerList
        customers={customers}
        onView={setViewCustomer}
        onAdd={async () => {
          if (await checkWritable()) setShowAdd(true)
        }}
        onAction={onAction}
      />

      {viewCustomer && (
        <CustomerDetailDrawer
          customer={viewCustomer}
          onClose={() => setViewCustomer(null)}
          onEdit={async c => {
            if (await checkWritable()) {
              setViewCustomer(null)
              setEditCustomer(c)
            }
          }}
          onSaveNotes={async (id, notes) => {
            try {
              await customerService.updateCustomer(id, { notes })
              await refresh()
              onDataChanged?.()
              onAction('Notes saved successfully', 'success')
            } catch (err) {
              onAction(err instanceof Error ? err.message : 'Unable to save notes.', 'error')
            }
          }}
          onSetStatus={async (id, status) => {
            try {
              await customerService.setStatus(id, status)
              await refresh()
              onDataChanged?.()
              onAction(`Customer status updated to ${status}`, 'success')
            } catch (err) {
              onAction(err instanceof Error ? err.message : 'Unable to update status.', 'error')
            }
          }}
          onAction={onAction}
        />
      )}

      {(showAdd || editCustomer) && (
        <AddCustomerDrawer
          editCustomer={editCustomer ?? undefined}
          onClose={() => {
            setShowAdd(false)
            setEditCustomer(null)
          }}
          onError={msg => onAction(msg, 'error')}
          onSave={async (msg, form) => {
            if (!form) {
              setShowAdd(false)
              setEditCustomer(null)
              return
            }
            try {
              if (editCustomer) {
                await customerService.updateCustomer(editCustomer.id, {
                  ...form,
                  creditLimit: Number(form.creditLimit) || 0,
                })
                await refresh()
                onDataChanged?.()
                setEditCustomer(null)
                onAction(`Customer "${form.name}" updated`, 'success')
              } else {
                await customerService.createCustomer({
                  ...form,
                  creditLimit: Number(form.creditLimit) || 0,
                })
                await refresh()
                onDataChanged?.()
                setShowAdd(false)
                onAction(msg, 'success')
              }
            } catch (error) {
              onAction(error instanceof Error ? error.message : 'Customer could not be saved.', 'error')
            }
          }}
        />
      )}
    </div>
  )
}
