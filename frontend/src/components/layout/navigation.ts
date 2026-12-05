import {
  ArrowLeftRight,
  Boxes,
  Building2,
  LayoutDashboard,
  type LucideIcon,
  Pill,
  ReceiptText,
  ShoppingCart,
  Users,
} from 'lucide-react'
import type { Role } from '../../types/api'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  roles?: Role[]
  end?: boolean
  /** Overrides the default URL matching, e.g. to keep a section lit on its detail pages. */
  isActive?: (pathname: string) => boolean
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

// `roles` must match the route guards in routes/AppRoutes.tsx.
export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [{ label: 'Dashboard', to: '/', icon: LayoutDashboard, end: true }],
  },
  {
    label: 'Sales',
    items: [
      { label: 'New sale', to: '/sales/new', icon: ShoppingCart },
      {
        label: 'Sales history',
        to: '/sales',
        icon: ReceiptText,
        isActive: (pathname) => pathname === '/sales' || /^\/sales\/\d+/.test(pathname),
      },
    ],
  },
  {
    label: 'Stock',
    items: [
      { label: 'Medicines', to: '/medicines', icon: Pill },
      { label: 'Inventory', to: '/inventory', icon: Boxes, end: true },
      { label: 'Stock movements', to: '/inventory/movements', icon: ArrowLeftRight },
    ],
  },
  {
    label: 'Administration',
    items: [
      { label: 'Branches', to: '/branches', icon: Building2, roles: ['SUPER_ADMIN'] },
      { label: 'Users', to: '/users', icon: Users, roles: ['SUPER_ADMIN', 'BRANCH_ADMIN'] },
    ],
  },
]
