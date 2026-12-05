import { useQuery } from '@tanstack/react-query'
import { Boxes, Pencil, Power, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { inventoryApi } from '../../api/inventory'
import { medicinesApi } from '../../api/medicines'
import { ActiveBadge } from '../../components/common/Badge'
import { Button } from '../../components/common/Button'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { PageHeader } from '../../components/common/PageHeader'
import { ErrorState, LoadingState } from '../../components/common/States'
import { DataTable, type Column } from '../../components/tables/DataTable'
import { useCurrentUser } from '../../hooks/useAuth'
import type { Batch } from '../../types/api'
import { formatDate, formatDateTime, formatMoney } from '../../utils/format'
import { isAdmin, isSuperAdmin } from '../../utils/roles'
import { StockStatusBadge } from '../inventory/StockStatusBadge'
import { MedicineFormModal } from './MedicineFormModal'
import { useMedicineActions } from './useMedicineActions'

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-slate-800">{children || <span className="text-slate-400">—</span>}</dd>
    </div>
  )
}

export function MedicineDetailPage() {
  const id = Number(useParams().id)
  const user = useCurrentUser()
  const navigate = useNavigate()
  const canManage = isAdmin(user)

  const [editing, setEditing] = useState(false)
  const [confirm, setConfirm] = useState<'deactivate' | 'delete' | null>(null)
  const { setActive, remove } = useMedicineActions()

  const medicine = useQuery({ queryKey: ['medicines', 'detail', id], queryFn: () => medicinesApi.get(id) })
  const batches = useQuery({
    queryKey: ['inventory', 'medicine', id],
    queryFn: () => inventoryApi.all({ medicine: id, ordering: 'expiry_date' }),
  })

  if (medicine.isLoading) return <LoadingState />
  if (medicine.error || !medicine.data) return <ErrorState error={medicine.error} onRetry={() => medicine.refetch()} />

  const item = medicine.data
  const sellableUnits = (batches.data ?? [])
    .filter((batch) => !batch.is_expired)
    .reduce((sum, batch) => sum + batch.quantity, 0)

  const columns: Column<Batch>[] = [
    { header: 'Batch', cell: (batch) => <span className="font-medium text-navy">{batch.batch_number}</span> },
    ...(isSuperAdmin(user) ? [{ header: 'Branch', cell: (batch: Batch) => batch.branch_code }] : []),
    { header: 'Expiry', cell: (batch) => formatDate(batch.expiry_date) },
    { header: 'Quantity', align: 'right', cell: (batch) => batch.quantity },
    { header: 'Unit price', align: 'right', cell: (batch) => formatMoney(batch.unit_price) },
    { header: 'Status', cell: (batch) => <StockStatusBadge batch={batch} /> },
  ]

  function handleConfirm() {
    if (confirm === 'deactivate') {
      setActive.mutate({ medicine: item, active: false }, { onSettled: () => setConfirm(null) })
    } else if (confirm === 'delete') {
      remove.mutate(item, {
        onSuccess: ({ deactivated }) => {
          if (!deactivated) navigate('/medicines', { replace: true })
        },
        onSettled: () => setConfirm(null),
      })
    }
  }

  return (
    <>
      <PageHeader
        title={item.name}
        breadcrumbs={[{ label: 'Medicines', to: '/medicines' }, { label: item.name }]}
        actions={
          canManage && (
            <>
              <Button icon={Pencil} onClick={() => setEditing(true)}>
                Edit
              </Button>
              {item.is_active ? (
                <Button icon={Power} onClick={() => setConfirm('deactivate')}>
                  Deactivate
                </Button>
              ) : (
                <Button icon={Power} loading={setActive.isPending} onClick={() => setActive.mutate({ medicine: item, active: true })}>
                  Activate
                </Button>
              )}
              <Button variant="ghost" icon={Trash2} className="text-red-600 hover:text-red-700" onClick={() => setConfirm('delete')}>
                Delete
              </Button>
            </>
          )
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card p-4 lg:col-span-2">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label="Generic name">{item.generic_name}</Detail>
            <Detail label="Category">{item.category_name}</Detail>
            <Detail label="Manufacturer">{item.manufacturer}</Detail>
            <Detail label="Default selling price">{formatMoney(item.selling_price)}</Detail>
            <Detail label="Status">
              <ActiveBadge active={item.is_active} />
            </Detail>
            <Detail label="Last updated">{formatDateTime(item.updated_at)}</Detail>
            <div className="sm:col-span-2">
              <Detail label="Description">{item.description}</Detail>
            </div>
          </dl>
        </section>

        <section className="card p-4">
          <p className="text-xs font-medium text-slate-500">Sellable stock</p>
          <p className="mt-2 text-2xl font-semibold text-navy tabular-nums">
            {batches.isLoading ? '…' : sellableUnits.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Units in non-expired batches{isSuperAdmin(user) ? ' across all branches' : ` at ${user.branch_name}`}.
          </p>
        </section>
      </div>

      <h2 className="mt-6 mb-2 text-sm font-semibold">Batches</h2>
      <DataTable
        columns={columns}
        rows={batches.data}
        rowKey={(batch) => batch.id}
        isLoading={batches.isLoading}
        error={batches.error}
        onRetry={() => batches.refetch()}
        empty={{ icon: Boxes, title: 'No batches yet', message: 'Stock added for this medicine will appear here.' }}
      />

      {editing && <MedicineFormModal medicine={item} onClose={() => setEditing(false)} />}

      <ConfirmDialog
        open={confirm !== null}
        title={confirm === 'delete' ? 'Delete medicine?' : 'Deactivate medicine?'}
        confirmLabel={confirm === 'delete' ? 'Delete' : 'Deactivate'}
        destructive
        loading={setActive.isPending || remove.isPending}
        onCancel={() => setConfirm(null)}
        onConfirm={handleConfirm}
      >
        {confirm === 'delete' ? (
          <>
            <strong className="text-navy">{item.name}</strong> will be permanently removed. If it has any stock or sales
            history it will be deactivated instead, so past records stay intact.
          </>
        ) : (
          <>
            <strong className="text-navy">{item.name}</strong> will no longer be available for new sales or stock-in.
          </>
        )}
      </ConfirmDialog>
    </>
  )
}
