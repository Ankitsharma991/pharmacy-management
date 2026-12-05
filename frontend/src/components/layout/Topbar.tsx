import { Building2, Menu } from 'lucide-react'
import { useCurrentUser } from '../../hooks/useAuth'
import { fullName } from '../../utils/format'
import { ROLE_LABELS, isSuperAdmin } from '../../utils/roles'

export function Topbar({ onMenuClick }: { onMenuClick: () => void }) {
  const user = useCurrentUser()
  const name = fullName(user)
  const initials = name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-white px-4 sm:px-6 print:hidden">
      <button type="button" onClick={onMenuClick} className="text-slate-500 hover:text-navy lg:hidden" aria-label="Open menu">
        <Menu className="size-5" />
      </button>

      <div className="flex min-w-0 items-center gap-1.5 text-slate-500">
        <Building2 className="size-4 shrink-0" />
        <span className="truncate">{isSuperAdmin(user) ? 'All branches' : user.branch_name}</span>
      </div>

      <div className="ml-auto flex items-center gap-3">
        <div className="hidden text-right leading-tight sm:block">
          <p className="font-medium text-navy">{name}</p>
          <p className="text-xs text-slate-500">{ROLE_LABELS[user.role]}</p>
        </div>
        <div
          className="flex size-8 items-center justify-center rounded-full bg-navy text-xs font-semibold text-white"
          title={`${name} · ${ROLE_LABELS[user.role]}`}
        >
          {initials}
        </div>
      </div>
    </header>
  )
}
