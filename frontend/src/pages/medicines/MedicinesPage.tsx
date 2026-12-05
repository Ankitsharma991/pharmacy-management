import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Pencil, Pill, Plus, Power, Tags } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { medicinesApi } from '../../api/medicines'
import { ActiveBadge } from '../../components/common/Badge'
import { Button } from '../../components/common/Button'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { PageHeader } from '../../components/common/PageHeader'
import { Pagination } from '../../components/common/Pagination'
import { SearchInput } from '../../components/forms/SearchInput'
import { CategorySelect } from '../../components/forms/selects'
import { DataTable, type Column } from '../../components/tables/DataTable'
import { useCurrentUser } from '../../hooks/useAuth'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import type { Medicine } from '../../types/api'
import { formatMoney } from '../../utils/format'
import { isAdmin } from '../../utils/roles'
import { CategoriesModal } from './CategoriesModal'
import { MedicineFormModal } from './MedicineFormModal'
import { useMedicineActions } from './useMedicineActions'

type StatusFilter = '' | 'active' | 'inactive'

export function MedicinesPage() {
  const user = useCurrentUser()
  const canManage = isAdmin(user)

  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState<StatusFilter>('active')
  const [page, setPage] = useState(1)
  const debouncedSearch = useDebouncedValue(search)

  const [formMedicine, setFormMedicine] = useState<Medicine | 'new' | null>(null)
  const [showCategories, setShowCategories] = useState(false)
  const [toDeactivate, setToDeactivate] = useState<Medicine | null>(null)
  const { setActive } = useMedicineActions()

  const filters = {
    search: debouncedSearch,
    category,
    is_active: status === '' ? undefined : status === 'active',
    page,
  }
  const medicines = useQuery({
    queryKey: ['medicines', 'list', filters],
    queryFn: () => medicinesApi.list(filters),
    placeholderData: keepPreviousData,
  })

  const columns: Column<Medicine>[] = [
    {
      header: 'Medicine',
      cell: (medicine) => (
        <div>
          <Link to={`/medicines/${medicine.id}`} className="link">
            {medicine.name}
          </Link>
          {medicine.generic_name && <p className="text-xs text-slate-500">{medicine.generic_name}</p>}
        </div>
      ),
    },
    { header: 'Category', cell: (medicine) => medicine.category_name },
    { header: 'Manufacturer', cell: (medicine) => medicine.manufacturer || <span className="text-slate-400">—</span> },
    { header: 'Selling price', align: 'right', cell: (medicine) => formatMoney(medicine.selling_price) },
    { header: 'Status', cell: (medicine) => <ActiveBadge active={medicine.is_active} /> },
  ]

  if (canManage) {
    columns.push({
      header: 'Actions',
      align: 'right',
      cell: (medicine) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setFormMedicine(medicine)}>
            Edit
          </Button>
          {medicine.is_active ? (
            <Button size="sm" variant="ghost" icon={Power} onClick={() => setToDeactivate(medicine)}>
              Deactivate
            </Button>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              icon={Power}
              loading={setActive.isPending && setActive.variables?.medicine.id === medicine.id}
              onClick={() => setActive.mutate({ medicine, active: true })}
            >
              Activate
            </Button>
          )}
        </div>
      ),
    })
  }

  return (
    <>
      <PageHeader
        title="Medicines"
        description="The shared medicine catalog. Stock levels are tracked per branch under Inventory."
        actions={
          canManage && (
            <>
              <Button icon={Tags} onClick={() => setShowCategories(true)}>
                Categories
              </Button>
              <Button variant="primary" icon={Plus} onClick={() => setFormMedicine('new')}>
                Add medicine
              </Button>
            </>
          )
        }
      />

      <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_200px_160px]">
        <SearchInput
          value={search}
          onChange={(value) => {
            setSearch(value)
            setPage(1)
          }}
          placeholder="Search by name, generic name or manufacturer"
        />
        <CategorySelect
          aria-label="Category"
          value={category}
          onChange={(event) => {
            setCategory(event.target.value)
            setPage(1)
          }}
        />
        <select
          aria-label="Status"
          className="input"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as StatusFilter)
            setPage(1)
          }}
        >
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="">All statuses</option>
        </select>
      </div>

      <DataTable
        columns={columns}
        rows={medicines.data?.results}
        rowKey={(medicine) => medicine.id}
        isLoading={medicines.isLoading}
        error={medicines.error}
        onRetry={() => medicines.refetch()}
        empty={{
          icon: Pill,
          title: debouncedSearch || category ? 'No medicines match these filters' : 'No medicines yet',
          message: canManage ? 'Add a medicine to start tracking stock.' : undefined,
        }}
        footer={<Pagination page={page} count={medicines.data?.count ?? 0} onChange={setPage} />}
      />

      {formMedicine && (
        <MedicineFormModal
          medicine={formMedicine === 'new' ? undefined : formMedicine}
          onClose={() => setFormMedicine(null)}
        />
      )}
      {showCategories && <CategoriesModal onClose={() => setShowCategories(false)} />}

      <ConfirmDialog
        open={!!toDeactivate}
        title="Deactivate medicine?"
        confirmLabel="Deactivate"
        destructive
        loading={setActive.isPending}
        onCancel={() => setToDeactivate(null)}
        onConfirm={() =>
          toDeactivate &&
          setActive.mutate({ medicine: toDeactivate, active: false }, { onSettled: () => setToDeactivate(null) })
        }
      >
        <strong className="text-navy">{toDeactivate?.name}</strong> will no longer be available for new sales or stock-in.
        Existing stock and invoices are kept, and you can activate it again later.
      </ConfirmDialog>
    </>
  )
}
