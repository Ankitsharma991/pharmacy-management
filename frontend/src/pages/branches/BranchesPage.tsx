import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Building2, Pencil, Plus, Power } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { branchesApi } from '../../api/branches'
import { ActiveBadge } from '../../components/common/Badge'
import { Button } from '../../components/common/Button'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { PageHeader } from '../../components/common/PageHeader'
import { Pagination } from '../../components/common/Pagination'
import { SearchInput } from '../../components/forms/SearchInput'
import { DataTable, type Column } from '../../components/tables/DataTable'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import type { Branch } from '../../types/api'
import { BranchFormModal } from './BranchFormModal'
import { useBranchStatus } from './useBranchStatus'

export function BranchesPage() {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const debouncedSearch = useDebouncedValue(search)
  const [formBranch, setFormBranch] = useState<Branch | 'new' | null>(null)
  const [toDeactivate, setToDeactivate] = useState<Branch | null>(null)
  const setStatus = useBranchStatus()

  const filters = { search: debouncedSearch, page }
  const branches = useQuery({
    queryKey: ['branches', 'list', filters],
    queryFn: () => branchesApi.list(filters),
    placeholderData: keepPreviousData,
  })

  const columns: Column<Branch>[] = [
    {
      header: 'Branch',
      cell: (branch) => (
        <Link to={`/branches/${branch.id}`} className="link">
          {branch.name}
        </Link>
      ),
    },
    { header: 'Code', cell: (branch) => <span className="font-mono text-xs">{branch.code}</span> },
    { header: 'Contact', cell: (branch) => branch.contact_number },
    { header: 'Address', cell: (branch) => <span className="line-clamp-1 max-w-xs">{branch.address}</span> },
    { header: 'Status', cell: (branch) => <ActiveBadge active={branch.is_active} /> },
    {
      header: 'Actions',
      align: 'right',
      cell: (branch) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setFormBranch(branch)}>
            Edit
          </Button>
          {branch.is_active ? (
            <Button size="sm" variant="ghost" icon={Power} onClick={() => setToDeactivate(branch)}>
              Deactivate
            </Button>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              icon={Power}
              loading={setStatus.isPending && setStatus.variables?.branch.id === branch.id}
              onClick={() => setStatus.mutate({ branch, active: true })}
            >
              Activate
            </Button>
          )}
        </div>
      ),
    },
  ]

  return (
    <>
      <PageHeader
        title="Branches"
        description="Pharmacy branches. Each branch has its own staff, stock and invoices."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => setFormBranch('new')}>
            New branch
          </Button>
        }
      />

      <div className="mb-3 max-w-md">
        <SearchInput
          value={search}
          onChange={(value) => {
            setSearch(value)
            setPage(1)
          }}
          placeholder="Search by name or code"
        />
      </div>

      <DataTable
        columns={columns}
        rows={branches.data?.results}
        rowKey={(branch) => branch.id}
        isLoading={branches.isLoading}
        error={branches.error}
        onRetry={() => branches.refetch()}
        empty={{ icon: Building2, title: 'No branches found', message: 'Create the first branch to get started.' }}
        footer={<Pagination page={page} count={branches.data?.count ?? 0} onChange={setPage} />}
      />

      {formBranch && (
        <BranchFormModal branch={formBranch === 'new' ? undefined : formBranch} onClose={() => setFormBranch(null)} />
      )}

      <BranchDeactivateDialog
        branch={toDeactivate}
        loading={setStatus.isPending}
        onCancel={() => setToDeactivate(null)}
        onConfirm={(branch) => setStatus.mutate({ branch, active: false }, { onSettled: () => setToDeactivate(null) })}
      />
    </>
  )
}

export function BranchDeactivateDialog({
  branch,
  loading,
  onCancel,
  onConfirm,
}: {
  branch: Branch | null
  loading: boolean
  onCancel: () => void
  onConfirm: (branch: Branch) => void
}) {
  return (
    <ConfirmDialog
      open={!!branch}
      title="Deactivate branch?"
      confirmLabel="Deactivate"
      destructive
      loading={loading}
      onCancel={onCancel}
      onConfirm={() => branch && onConfirm(branch)}
    >
      <strong className="text-navy">{branch?.name}</strong> will stop accepting new sales and stock. Its users can still
      sign in and view existing records.
    </ConfirmDialog>
  )
}
