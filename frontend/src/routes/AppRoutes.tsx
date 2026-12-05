import { Route, Routes } from 'react-router-dom'
import { AppLayout } from '../components/layout/AppLayout'
import { LoginPage } from '../pages/auth/LoginPage'
import { BranchDetailPage } from '../pages/branches/BranchDetailPage'
import { BranchesPage } from '../pages/branches/BranchesPage'
import { DashboardPage } from '../pages/dashboard/DashboardPage'
import { InventoryPage } from '../pages/inventory/InventoryPage'
import { MovementsPage } from '../pages/inventory/MovementsPage'
import { MedicineDetailPage } from '../pages/medicines/MedicineDetailPage'
import { MedicinesPage } from '../pages/medicines/MedicinesPage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { NewSalePage } from '../pages/sales/NewSalePage'
import { SaleDetailPage } from '../pages/sales/SaleDetailPage'
import { SalesPage } from '../pages/sales/SalesPage'
import { UsersPage } from '../pages/users/UsersPage'
import { RequireAuth, RequireRole } from './guards'

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />

          <Route path="medicines" element={<MedicinesPage />} />
          <Route path="medicines/:id" element={<MedicineDetailPage />} />

          <Route path="inventory" element={<InventoryPage />} />
          <Route path="inventory/movements" element={<MovementsPage />} />

          <Route path="sales" element={<SalesPage />} />
          <Route path="sales/new" element={<NewSalePage />} />
          <Route path="sales/:id" element={<SaleDetailPage />} />

          <Route element={<RequireRole roles={['SUPER_ADMIN']} />}>
            <Route path="branches" element={<BranchesPage />} />
            <Route path="branches/:id" element={<BranchDetailPage />} />
          </Route>

          <Route element={<RequireRole roles={['SUPER_ADMIN', 'BRANCH_ADMIN']} />}>
            <Route path="users" element={<UsersPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  )
}
