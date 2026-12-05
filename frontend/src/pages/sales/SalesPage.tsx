import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Plus, ReceiptText } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { salesApi } from '../../api/sales'
import { buttonClass } from '../../components/common/button-styles'
import { PageHeader } from '../../components/common/PageHeader'
import { Pagination } from '../../components/common/Pagination'
import { SearchInput } from '../../components/forms/SearchInput'
import { BranchSelect } from '../../components/forms/selects'
import { DataTable, type Column } from '../../components/tables/DataTable'
import { useCurrentUser } from '../../hooks/useAuth'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import type { Sale } from '../../types/api'
import { formatDateTime, formatMoney } from '../../utils/format'
import { isSuperAdmin } from '../../utils/roles'

export function SalesPage() {
  const user = useCurrentUser()
  const showBranch = isSuperAdmin(user)

  const [search, setSearch] = useState('')
  const [branch, setBranch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const debouncedSearch = useDebouncedValue(search)

  const filters = { search: debouncedSearch, branch, date_from: dateFrom, date_to: dateTo, page }
  const sales = useQuery({
    queryKey: ['sales', 'list', filters],
    queryFn: () => salesApi.list(filters),
    placeholderData: keepPreviousData,
  })

  const update = (setter: (value: string) => void) => (value: string) => {
    setter(value)
    setPage(1)
  }

  const columns: Column<Sale>[] = [
    {
      header: 'Invoice',
      cell: (sale) => (
        <Link to={`/sales/${sale.id}`} className="link font-mono text-xs">
          {sale.invoice_number}
        </Link>
      ),
    },
    { header: 'Date', cell: (sale) => <span className="whitespace-nowrap">{formatDateTime(sale.created_at)}</span> },
    ...(showBranch ? [{ header: 'Branch', cell: (sale: Sale) => sale.branch_code }] : []),
    { header: 'Customer', cell: (sale) => sale.customer_name || <span className="text-slate-400">Walk-in</span> },
    { header: 'Created by', cell: (sale) => sale.created_by_username },
    { header: 'Items', align: 'right', cell: (sale) => sale.items.reduce((sum, item) => sum + item.quantity, 0) },
    {
      header: 'Total',
      align: 'right',
      cell: (sale) => <span className="font-medium text-navy">{formatMoney(sale.total_amount)}</span>,
    },
  ]

  return (
    <>
      <PageHeader
        title="Sales history"
        description="Invoices are final once created. Amounts are shown exactly as billed."
        actions={
          <Link to="/sales/new" className={buttonClass('primary')}>
            <Plus className="size-4" />
            New sale
          </Link>
        }
      />

      <div className={`mb-3 grid gap-2 sm:grid-cols-2 ${showBranch ? 'lg:grid-cols-[1fr_200px_160px_160px]' : 'lg:grid-cols-[1fr_160px_160px]'}`}>
        <SearchInput value={search} onChange={update(setSearch)} placeholder="Search invoice number or customer" />
        {showBranch && (
          <BranchSelect aria-label="Branch" value={branch} onChange={(event) => update(setBranch)(event.target.value)} />
        )}
        <input
          type="date"
          aria-label="From date"
          className="input"
          value={dateFrom}
          max={dateTo || undefined}
          onChange={(event) => update(setDateFrom)(event.target.value)}
        />
        <input
          type="date"
          aria-label="To date"
          className="input"
          value={dateTo}
          min={dateFrom || undefined}
          onChange={(event) => update(setDateTo)(event.target.value)}
        />
      </div>

      <DataTable
        columns={columns}
        rows={sales.data?.results}
        rowKey={(sale) => sale.id}
        isLoading={sales.isLoading}
        error={sales.error}
        onRetry={() => sales.refetch()}
        empty={{ icon: ReceiptText, title: 'No invoices found', message: 'Try a different date range or search.' }}
        footer={<Pagination page={page} count={sales.data?.count ?? 0} onChange={setPage} />}
      />
    </>
  )
}
