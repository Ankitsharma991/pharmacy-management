import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Power, Users } from 'lucide-react'
import { useState } from 'react'
import { getErrorMessage } from '../../api/errors'
import { usersApi } from '../../api/users'
import { ActiveBadge, Badge } from '../../components/common/Badge'
import { Button } from '../../components/common/Button'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { PageHeader } from '../../components/common/PageHeader'
import { Pagination } from '../../components/common/Pagination'
import { SearchInput } from '../../components/forms/SearchInput'
import { BranchSelect } from '../../components/forms/selects'
import { DataTable, type Column } from '../../components/tables/DataTable'
import { useCurrentUser } from '../../hooks/useAuth'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { useToast } from '../../hooks/useToast'
import type { Role, User } from '../../types/api'
import { formatDate, fullName } from '../../utils/format'
import { ROLE_LABELS, isSuperAdmin } from '../../utils/roles'
import { UserFormModal } from './UserFormModal'

export function UsersPage() {
  const actor = useCurrentUser()
  const actorIsSuper = isSuperAdmin(actor)
  const queryClient = useQueryClient()
  const toast = useToast()

  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const [branch, setBranch] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const debouncedSearch = useDebouncedValue(search)

  const [formUser, setFormUser] = useState<User | 'new' | null>(null)
  const [toDeactivate, setToDeactivate] = useState<User | null>(null)

  const filters = { search: debouncedSearch, role, branch, is_active: status, page }
  const users = useQuery({
    queryKey: ['users', 'list', filters],
    queryFn: () => usersApi.list(filters),
    placeholderData: keepPreviousData,
  })

  const setActive = useMutation({
    mutationFn: ({ user, active }: { user: User; active: boolean }) => usersApi.update(user.id, { is_active: active }),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      toast.success(`${saved.username} ${saved.is_active ? 'activated' : 'deactivated'}.`)
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  })

  // Mirrors the backend: branch admins can only manage staff, and nobody deactivates themselves here.
  const canEdit = (user: User) => actorIsSuper || user.role === 'STAFF'
  const canToggle = (user: User) => canEdit(user) && user.id !== actor.id

  const update = (setter: (value: string) => void) => (value: string) => {
    setter(value)
    setPage(1)
  }

  const columns: Column<User>[] = [
    {
      header: 'Name',
      cell: (user) => (
        <div>
          <p className="font-medium text-navy">{fullName(user)}</p>
          <p className="text-xs text-slate-500">{user.username}</p>
        </div>
      ),
    },
    { header: 'Email', cell: (user) => user.email || <span className="text-slate-400">—</span> },
    { header: 'Role', cell: (user) => <Badge tone={user.role === 'STAFF' ? 'neutral' : 'navy'}>{ROLE_LABELS[user.role]}</Badge> },
    ...(actorIsSuper ? [{ header: 'Branch', cell: (user: User) => user.branch_name ?? <span className="text-slate-400">All</span> }] : []),
    { header: 'Status', cell: (user) => <ActiveBadge active={user.is_active} /> },
    { header: 'Joined', cell: (user) => formatDate(user.date_joined.slice(0, 10)) },
    {
      header: 'Actions',
      align: 'right',
      cell: (user) => (
        <div className="flex justify-end gap-1">
          {canEdit(user) && (
            <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setFormUser(user)}>
              Edit
            </Button>
          )}
          {canToggle(user) &&
            (user.is_active ? (
              <Button size="sm" variant="ghost" icon={Power} onClick={() => setToDeactivate(user)}>
                Deactivate
              </Button>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                icon={Power}
                loading={setActive.isPending && setActive.variables?.user.id === user.id}
                onClick={() => setActive.mutate({ user, active: true })}
              >
                Activate
              </Button>
            ))}
        </div>
      ),
    },
  ]

  return (
    <>
      <PageHeader
        title="Users"
        description={actorIsSuper ? 'Everyone with access, across all branches.' : `Staff accounts at ${actor.branch_name}.`}
        actions={
          <Button variant="primary" icon={Plus} onClick={() => setFormUser('new')}>
            New user
          </Button>
        }
      />

      <div className={`mb-3 grid gap-2 sm:grid-cols-2 ${actorIsSuper ? 'lg:grid-cols-[1fr_170px_200px_150px]' : 'lg:grid-cols-[1fr_170px_150px]'}`}>
        <SearchInput value={search} onChange={update(setSearch)} placeholder="Search name, username or email" />
        <select aria-label="Role" className="input" value={role} onChange={(event) => update(setRole)(event.target.value)}>
          <option value="">All roles</option>
          {(Object.keys(ROLE_LABELS) as Role[]).map((value) => (
            <option key={value} value={value}>
              {ROLE_LABELS[value]}
            </option>
          ))}
        </select>
        {actorIsSuper && (
          <BranchSelect aria-label="Branch" value={branch} onChange={(event) => update(setBranch)(event.target.value)} />
        )}
        <select aria-label="Status" className="input" value={status} onChange={(event) => update(setStatus)(event.target.value)}>
          <option value="">All statuses</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
      </div>

      <DataTable
        columns={columns}
        rows={users.data?.results}
        rowKey={(user) => user.id}
        isLoading={users.isLoading}
        error={users.error}
        onRetry={() => users.refetch()}
        empty={{ icon: Users, title: 'No users found' }}
        footer={<Pagination page={page} count={users.data?.count ?? 0} onChange={setPage} />}
      />

      {formUser && <UserFormModal user={formUser === 'new' ? undefined : formUser} onClose={() => setFormUser(null)} />}

      <ConfirmDialog
        open={!!toDeactivate}
        title="Deactivate user?"
        confirmLabel="Deactivate"
        destructive
        loading={setActive.isPending}
        onCancel={() => setToDeactivate(null)}
        onConfirm={() =>
          toDeactivate && setActive.mutate({ user: toDeactivate, active: false }, { onSettled: () => setToDeactivate(null) })
        }
      >
        <strong className="text-navy">{toDeactivate?.username}</strong> will no longer be able to sign in. Their past
        sales and stock records are kept.
      </ConfirmDialog>
    </>
  )
}
