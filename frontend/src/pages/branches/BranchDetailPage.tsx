import { useQuery } from '@tanstack/react-query'
import { Pencil, Power, Users } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { branchesApi } from '../../api/branches'
import { inventoryApi } from '../../api/inventory'
import { salesApi } from '../../api/sales'
import { usersApi } from '../../api/users'
import { ActiveBadge, Badge } from '../../components/common/Badge'
import { Button } from '../../components/common/Button'
import { PageHeader } from '../../components/common/PageHeader'
import { ErrorState, LoadingState } from '../../components/common/States'
import { DataTable, type Column } from '../../components/tables/DataTable'
import type { User } from '../../types/api'
import { formatDateTime, fullName } from '../../utils/format'
import { ROLE_LABELS } from '../../utils/roles'
import { BranchDeactivateDialog } from './BranchesPage'
import { BranchFormModal } from './BranchFormModal'
import { useBranchStatus } from './useBranchStatus'

function Count({ label, value, to }: { label: string; value: ReactNode; to: string }) {
  return (
    <Link to={to} className="card block p-4 hover:border-slate-300">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-semibold text-navy tabular-nums">{value ?? '…'}</p>
    </Link>
  )
}

export function BranchDetailPage() {
  const id = Number(useParams().id)
  const [editing, setEditing] = useState(false)
  const [confirmDeactivate, setConfirmDeactivate] = useState(false)
  const setStatus = useBranchStatus()

  const branch = useQuery({ queryKey: ['branches', 'detail', id], queryFn: () => branchesApi.get(id) })
  const users = useQuery({ queryKey: ['users', 'branch', id], queryFn: () => usersApi.list({ branch: id }) })
  const batches = useQuery({
    queryKey: ['inventory', 'branch-count', id],
    queryFn: () => inventoryApi.list({ branch: id, in_stock: true, expired: false }),
  })
  const sales = useQuery({ queryKey: ['sales', 'branch-count', id], queryFn: () => salesApi.list({ branch: id }) })

  if (branch.isLoading) return <LoadingState />
  if (branch.error || !branch.data) return <ErrorState error={branch.error} onRetry={() => branch.refetch()} />

  const item = branch.data
  const columns: Column<User>[] = [
    {
      header: 'Name',
      cell: (user) => (
        <div>
          <p className="text-navy">{fullName(user)}</p>
          <p className="text-xs text-slate-500">{user.username}</p>
        </div>
      ),
    },
    { header: 'Role', cell: (user) => <Badge tone="navy">{ROLE_LABELS[user.role]}</Badge> },
    { header: 'Status', cell: (user) => <ActiveBadge active={user.is_active} /> },
  ]

  return (
    <>
      <PageHeader
        title={item.name}
        description={`${item.code} · ${item.contact_number}`}
        breadcrumbs={[{ label: 'Branches', to: '/branches' }, { label: item.name }]}
        actions={
          <>
            <Button icon={Pencil} onClick={() => setEditing(true)}>
              Edit
            </Button>
            {item.is_active ? (
              <Button icon={Power} onClick={() => setConfirmDeactivate(true)}>
                Deactivate
              </Button>
            ) : (
              <Button icon={Power} loading={setStatus.isPending} onClick={() => setStatus.mutate({ branch: item, active: true })}>
                Activate
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-4 md:grid-cols-4">
        <section className="card p-4 md:col-span-1">
          <p className="text-xs text-slate-500">Status</p>
          <div className="mt-1">
            <ActiveBadge active={item.is_active} />
          </div>
          <p className="mt-3 text-xs text-slate-500">Address</p>
          <p className="mt-0.5 whitespace-pre-line">{item.address}</p>
          <p className="mt-3 text-xs text-slate-500">Created</p>
          <p className="mt-0.5">{formatDateTime(item.created_at)}</p>
        </section>
        <Count label="Users" value={users.data?.count} to="/users" />
        <Count label="Sellable batches" value={batches.data?.count} to="/inventory" />
        <Count label="Invoices" value={sales.data?.count} to="/sales" />
      </div>

      <h2 className="mt-6 mb-2 text-sm font-semibold">Users in this branch</h2>
      <DataTable
        columns={columns}
        rows={users.data?.results}
        rowKey={(user) => user.id}
        isLoading={users.isLoading}
        error={users.error}
        onRetry={() => users.refetch()}
        empty={{ icon: Users, title: 'No users assigned', message: 'Create users from the Users page.' }}
      />

      {editing && <BranchFormModal branch={item} onClose={() => setEditing(false)} />}
      <BranchDeactivateDialog
        branch={confirmDeactivate ? item : null}
        loading={setStatus.isPending}
        onCancel={() => setConfirmDeactivate(false)}
        onConfirm={(target) => setStatus.mutate({ branch: target, active: false }, { onSettled: () => setConfirmDeactivate(false) })}
      />
    </>
  )
}
