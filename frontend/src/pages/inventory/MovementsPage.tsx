import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ArrowLeftRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { inventoryApi } from '../../api/inventory'
import { Badge, type BadgeTone } from '../../components/common/Badge'
import { PageHeader } from '../../components/common/PageHeader'
import { Pagination } from '../../components/common/Pagination'
import { BranchSelect, MedicineSelect } from '../../components/forms/selects'
import { DataTable, type Column } from '../../components/tables/DataTable'
import { useCurrentUser } from '../../hooks/useAuth'
import type { MovementType, StockMovement } from '../../types/api'
import { formatDateTime } from '../../utils/format'
import { isSuperAdmin } from '../../utils/roles'

const MOVEMENT_TYPES: Record<MovementType, { label: string; tone: BadgeTone }> = {
  IN: { label: 'Stock in', tone: 'green' },
  OUT: { label: 'Sale', tone: 'navy' },
  ADJUSTMENT: { label: 'Adjustment', tone: 'amber' },
}

export function MovementsPage() {
  const user = useCurrentUser()
  const showBranch = isSuperAdmin(user)

  const [type, setType] = useState('')
  const [medicine, setMedicine] = useState('')
  const [branch, setBranch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)

  const filters = { movement_type: type, medicine, branch, date_from: dateFrom, date_to: dateTo, page }
  const movements = useQuery({
    queryKey: ['movements', filters],
    queryFn: () => inventoryApi.movements(filters),
    placeholderData: keepPreviousData,
  })

  const update = (setter: (value: string) => void) => (event: { target: { value: string } }) => {
    setter(event.target.value)
    setPage(1)
  }

  const columns: Column<StockMovement>[] = [
    { header: 'Date', cell: (m) => <span className="whitespace-nowrap">{formatDateTime(m.created_at)}</span> },
    {
      header: 'Medicine',
      cell: (m) => (
        <div>
          <p>{m.medicine_name}</p>
          <p className="font-mono text-xs text-slate-500">{m.batch_number}</p>
        </div>
      ),
    },
    {
      header: 'Type',
      cell: (m) => <Badge tone={MOVEMENT_TYPES[m.movement_type].tone}>{MOVEMENT_TYPES[m.movement_type].label}</Badge>,
    },
    {
      header: 'Change',
      align: 'right',
      cell: (m) => (
        <span className={`font-medium ${m.quantity > 0 ? 'text-emerald-700' : 'text-red-600'}`}>
          {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
        </span>
      ),
    },
    {
      header: 'Stock',
      align: 'right',
      cell: (m) => (
        <span className="whitespace-nowrap text-slate-500">
          {m.previous_quantity} → <span className="text-slate-800">{m.new_quantity}</span>
        </span>
      ),
    },
    {
      header: 'Reference',
      cell: (m) =>
        m.sale ? (
          <Link to={`/sales/${m.sale}`} className="link">
            {m.invoice_number}
          </Link>
        ) : (
          <span className="text-slate-600">{m.remarks || '—'}</span>
        ),
    },
    { header: 'By', cell: (m) => m.performed_by_username },
  ]

  return (
    <>
      <PageHeader
        title="Stock movements"
        description="Every change to stock is recorded here and cannot be edited or deleted."
        breadcrumbs={[{ label: 'Inventory', to: '/inventory' }, { label: 'Stock movements' }]}
      />

      <div className={`mb-3 grid gap-2 sm:grid-cols-2 ${showBranch ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
        <select aria-label="Movement type" className="input" value={type} onChange={update(setType)}>
          <option value="">All movement types</option>
          {Object.entries(MOVEMENT_TYPES).map(([value, { label }]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <MedicineSelect aria-label="Medicine" activeOnly={false} value={medicine} onChange={update(setMedicine)} />
        {showBranch && <BranchSelect aria-label="Branch" value={branch} onChange={update(setBranch)} />}
        <input type="date" aria-label="From date" className="input" value={dateFrom} max={dateTo || undefined} onChange={update(setDateFrom)} />
        <input type="date" aria-label="To date" className="input" value={dateTo} min={dateFrom || undefined} onChange={update(setDateTo)} />
      </div>

      <DataTable
        columns={columns}
        rows={movements.data?.results}
        rowKey={(m) => m.id}
        isLoading={movements.isLoading}
        error={movements.error}
        onRetry={() => movements.refetch()}
        empty={{ icon: ArrowLeftRight, title: 'No stock movements', message: 'Stock-ins, sales and adjustments appear here.' }}
        footer={<Pagination page={page} count={movements.data?.count ?? 0} onChange={setPage} />}
      />
    </>
  )
}
