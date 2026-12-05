import type { Role, User } from '../types/api'

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: 'Super Admin',
  BRANCH_ADMIN: 'Branch Admin',
  STAFF: 'Staff',
}

export const isSuperAdmin = (user: User | null) => user?.role === 'SUPER_ADMIN'

/** Super admins and branch admins: may change catalog, stock and users. */
export const isAdmin = (user: User | null) =>
  user?.role === 'SUPER_ADMIN' || user?.role === 'BRANCH_ADMIN'
