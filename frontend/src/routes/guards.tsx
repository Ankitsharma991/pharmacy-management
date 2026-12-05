import { Loader2, ShieldOff } from 'lucide-react'
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import { buttonClass } from '../components/common/button-styles'
import { useAuth, useCurrentUser } from '../hooks/useAuth'
import type { Role } from '../types/api'

export function RequireAuth() {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center gap-2 text-slate-500">
        <Loader2 className="size-4 animate-spin" />
        Restoring your session…
      </div>
    )
  }
  if (status === 'signed-out') return <Navigate to="/login" replace />
  if (status === 'anonymous') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  return <Outlet />
}

/** Blocks direct URL access to pages the user's role can't use. The backend enforces this too. */
export function RequireRole({ roles }: { roles: Role[] }) {
  const user = useCurrentUser()
  if (roles.includes(user.role)) return <Outlet />

  return (
    <div className="flex flex-col items-center gap-3 py-20 text-center">
      <ShieldOff className="size-8 text-slate-300" />
      <h1 className="text-lg font-semibold">You don't have access to this page</h1>
      <p className="max-w-sm text-slate-500">This section is only available to administrators with the right role.</p>
      <Link to="/" className={buttonClass('secondary')}>
        Back to dashboard
      </Link>
    </div>
  )
}
