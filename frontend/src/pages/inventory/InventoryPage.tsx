import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ArrowLeftRight, Boxes, PackagePlus, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { inventoryApi } from '../../api/inventory'
import { Button } from '../../components/common/Button'
import { buttonClass } from '../../components/common/button-styles'
import { PageHeader } from '../../components/common/PageHeader'
import { Pagination } from '../../components/common/Pagination'
import { SearchInput } from '../../components/forms/SearchInput'
import { BranchSelect, MedicineSelect } from '../../components/forms/selects'
import { DataTable, type Column } from '../../components/tables/DataTable'
import { useCurrentUser } from '../../hooks/useAuth'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import type { Batch, QueryParams } from '../../types/api'
import { addDays, daysUntil, formatDate, formatMoney, toISODate } from '../../utils/format'
import { isAdmin, isSuperAdmin } from '../../utils/roles'
import { EXPIRY_WARNING_DAYS } from '../../utils/stock'
import { AdjustStockModal } from './AdjustStockModal'
import { StockInModal } from './StockInModal'
import { StockStatusBadge } from './StockStatusBadge'

const STATUS_FILTERS = {
  '': { label: 'All batches', params: {} },
  in_stock: { label: 'Sellable', params: { in_stock: true, expired: false } },
  expiring: { label: `Expiring in ${EXPIRY_WARNING_DAYS} days`, params: null },
  out: { label: 'Out of stock', params: { in_stock: false } },
  expired: { label: 'Expired', params: { expired: true } },
} as const

type StatusFilter = keyof typeof STATUS_FILTERS

function statusParams(status: StatusFilter): QueryParams {
  if (status === 'expiring') {
    return {
      expired: false,
      in_stock: true,
      expires_before: toISODate(addDays(new Date(), EXPIRY_WARNING_DAYS + 1)),
    }
  }
  return STATUS_FILTERS[status].params ?? {}
}

function ExpiryCell({ batch }: { batch: Batch }) {
  const days = daysUntil(batch.expiry_date)
  let note = `${days} days left`
  if (batch.is_expired) note = 'Expired'
  else if (days === 1) note = '1 day left'
  return (
    <div>
      <p>{formatDate(batch.expiry_date)}</p>
      <p className={`text-xs ${batch.is_expired ? 'text-red-600' : days <= EXPIRY_WARNING_DAYS ? 'text-amber-600' : 'text-slate-500'}`}>
        {note}
      </p>
    </div>
  )
}

export function InventoryPage() {
  const user = useCurrentUser()
  const canManage = isAdmin(user)
  const showBranch = isSuperAdmin(user)
  const [searchParams] = useSearchParams()

  const initialStatus = searchParams.get('status') ?? ''
  const [status, setStatus] = useState<StatusFilter>(initialStatus in STATUS_FILTERS ? (initialStatus as StatusFilter) : '')
  const [search, setSearch] = useState('')
  const [medicine, setMedicine] = useState('')
  const [branch, setBranch] = useState('')
  const [page, setPage] = useState(1)
  const debouncedSearch = useDebouncedValue(search)

  const [stockInOpen, setStockInOpen] = useState(false)
  const [adjusting, setAdjusting] = useState<Batch | null>(null)

  const filters: QueryParams = {
    ...statusParams(status),
    search: debouncedSearch,
    medicine,
    branch,
    ordering: 'expiry_date',
    page,
  }
  const inventory = useQuery({
    queryKey: ['inventory', 'list', filters],
    queryFn: () => inventoryApi.list(filters),
    placeholderData: keepPreviousData,
  })

  const resetPage = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value)
    setPage(1)
  }

  const columns: Column<Batch>[] = [
    {
      header: 'Medicine',
      cell: (batch) => (
        <Link to={`/medicines/${batch.medicine}`} className="link">
          {batch.medicine_name}
        </Link>
      ),
    },
    ...(showBranch ? [{ header: 'Branch', cell: (batch: Batch) => batch.branch_code }] : []),
    { header: 'Batch', cell: (batch) => <span className="font-mono text-xs">{batch.batch_number}</span> },
    { header: 'Expiry', cell: (batch) => <ExpiryCell batch={batch} /> },
    { header: 'Qty', align: 'right', cell: (batch) => <span className="font-medium text-navy">{batch.quantity}</span> },
    {
      header: 'Purchase',
      align: 'right',
      cell: (batch) => (batch.purchase_price ? formatMoney(batch.purchase_price) : <span className="text-slate-400">—</span>),
    },
    {
      header: 'Selling',
      align: 'right',
      cell: (batch) => (
        <div>
          <p>{formatMoney(batch.unit_price)}</p>
          {batch.selling_price === null && <p className="text-xs text-slate-400">default</p>}
        </div>
      ),
    },
    { header: 'Status', cell: (batch) => <StockStatusBadge batch={batch} /> },
  ]

  if (canManage) {
    columns.push({
      header: 'Actions',
      align: 'right',
      cell: (batch) => (
        <Button size="sm" variant="ghost" icon={SlidersHorizontal} onClick={() => setAdjusting(batch)}>
          Adjust
        </Button>
      ),
    })
  }

  return (
    <>
      <PageHeader
        title="Inventory"
        description={`Batch-wise stock ${showBranch ? 'across all branches' : `at ${user.branch_name}`}, earliest expiry first.`}
        actions={
          <>
            <Link to="/inventory/movements" className={buttonClass('secondary')}>
              <ArrowLeftRight className="size-4" />
              Stock movements
            </Link>
            {canManage && (
              <Button variant="primary" icon={PackagePlus} onClick={() => setStockInOpen(true)}>
                Add stock
              </Button>
            )}
          </>
        }
      />

      <div className={`mb-3 grid gap-2 ${showBranch ? 'md:grid-cols-[1fr_200px_200px_180px]' : 'md:grid-cols-[1fr_220px_200px]'}`}>
        <SearchInput value={search} onChange={resetPage(setSearch)} placeholder="Search medicine or batch number" />
        <MedicineSelect
          aria-label="Medicine"
          activeOnly={false}
          value={medicine}
          onChange={(event) => resetPage(setMedicine)(event.target.value)}
        />
        {showBranch && (
          <BranchSelect aria-label="Branch" value={branch} onChange={(event) => resetPage(setBranch)(event.target.value)} />
        )}
        <select
          aria-label="Stock status"
          className="input"
          value={status}
          onChange={(event) => resetPage(setStatus)(event.target.value as StatusFilter)}
        >
          {Object.entries(STATUS_FILTERS).map(([value, { label }]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <DataTable
        columns={columns}
        rows={inventory.data?.results}
        rowKey={(batch) => batch.id}
        isLoading={inventory.isLoading}
        error={inventory.error}
        onRetry={() => inventory.refetch()}
        empty={{
          icon: Boxes,
          title: 'No batches found',
          message: canManage ? 'Use "Add stock" to receive a new batch.' : 'Try a different filter.',
        }}
        footer={<Pagination page={page} count={inventory.data?.count ?? 0} onChange={setPage} />}
      />

      {stockInOpen && <StockInModal onClose={() => setStockInOpen(false)} />}
      {adjusting && <AdjustStockModal batch={adjusting} onClose={() => setAdjusting(null)} />}
    </>
  )
}
