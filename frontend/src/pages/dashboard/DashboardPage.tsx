import {
  AlertTriangle,
  Boxes,
  CalendarClock,
  PackageX,
  Pill,
  ReceiptText,
  ShoppingCart,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../../components/common/Badge'
import { buttonClass } from '../../components/common/button-styles'
import { PageHeader } from '../../components/common/PageHeader'
import { EmptyState, ErrorState, LoadingState } from '../../components/common/States'
import { useCurrentUser } from '../../hooks/useAuth'
import { daysUntil, formatCents, formatDate, formatDateTime, formatMoney } from '../../utils/format'
import { isSuperAdmin } from '../../utils/roles'
import { EXPIRY_WARNING_DAYS, LOW_STOCK_THRESHOLD } from '../../utils/stock'
import { useDashboardData } from './useDashboardData'

interface StatCardProps {
  label: string
  icon: LucideIcon
  value: ReactNode
  hint?: ReactNode
  isLoading: boolean
  hasError: boolean
  warn?: boolean
}

function StatCard({ label, icon: Icon, value, hint, isLoading, hasError, warn }: StatCardProps) {
  let content: ReactNode = value
  if (isLoading) content = <span className="inline-block h-6 w-16 animate-pulse rounded bg-slate-100" />
  else if (hasError) content = <span className="text-sm font-normal text-red-600">Unavailable</span>

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between text-xs font-medium text-slate-500">
        {label}
        <Icon className={`size-4 ${warn ? 'text-amber-500' : 'text-slate-400'}`} />
      </div>
      <div className={`mt-2 text-2xl font-semibold tabular-nums ${warn ? 'text-amber-600' : 'text-navy'}`}>
        {content}
      </div>
      {hint && !isLoading && !hasError && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  )
}

function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="card">
      <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  )
}

export function DashboardPage() {
  const user = useCurrentUser()
  const { activeMedicines, stock, expiringSoon, expiredOnShelf, todaysSales, recentSales } = useDashboardData()
  const scope = isSuperAdmin(user) ? 'all branches' : user.branch_name

  const lowStockCount = stock.lowStock?.length ?? 0
  const expiringCount = expiringSoon.data?.count ?? 0

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`Today's activity and stock health for ${scope}.`}
        actions={
          <Link to="/sales/new" className={buttonClass('primary')}>
            <ShoppingCart className="size-4" />
            New sale
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Today's sales"
          icon={TrendingUp}
          isLoading={todaysSales.isLoading}
          hasError={!!todaysSales.error}
          value={todaysSales.data && formatCents(todaysSales.data.revenueCents)}
          hint={todaysSales.data && `${todaysSales.data.count} invoice${todaysSales.data.count === 1 ? '' : 's'}`}
        />
        <StatCard
          label="Total invoices"
          icon={ReceiptText}
          isLoading={recentSales.isLoading}
          hasError={!!recentSales.error}
          value={recentSales.data?.count}
          hint="All time"
        />
        <StatCard
          label="Active medicines"
          icon={Pill}
          isLoading={activeMedicines.isLoading}
          hasError={!!activeMedicines.error}
          value={activeMedicines.data?.count}
          hint="In the catalog"
        />
        <StatCard
          label="Units in stock"
          icon={Boxes}
          isLoading={stock.isLoading}
          hasError={!!stock.error}
          value={stock.totalUnits?.toLocaleString()}
          hint="Sellable, excluding expired"
        />
        <StatCard
          label="Low stock"
          icon={PackageX}
          isLoading={stock.isLoading}
          hasError={!!stock.error}
          value={lowStockCount}
          hint={`${LOW_STOCK_THRESHOLD} units or fewer`}
          warn={lowStockCount > 0}
        />
        <StatCard
          label="Expiring soon"
          icon={CalendarClock}
          isLoading={expiringSoon.isLoading}
          hasError={!!expiringSoon.error}
          value={expiringCount}
          hint={`Batches within ${EXPIRY_WARNING_DAYS} days`}
          warn={expiringCount > 0}
        />
      </div>

      {(expiredOnShelf.data?.count ?? 0) > 0 && (
        <div className="mt-4 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-red-700">
          <AlertTriangle className="size-4 shrink-0" />
          <span>
            {expiredOnShelf.data?.count} expired batch{expiredOnShelf.data?.count === 1 ? ' still has' : 'es still have'} stock.
            They can't be sold and should be removed.
          </span>
          <Link to="/inventory?status=expired" className="ml-auto font-medium whitespace-nowrap underline">
            Review
          </Link>
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <Panel
            title="Recent sales"
            action={
              <Link to="/sales" className="link text-xs">
                View all
              </Link>
            }
          >
            {recentSales.isLoading && <LoadingState />}
            {recentSales.error && <ErrorState error={recentSales.error} onRetry={() => recentSales.refetch()} />}
            {recentSales.data?.results.length === 0 && (
              <EmptyState icon={ReceiptText} title="No sales yet" message="Invoices you create will show up here." />
            )}
            {!!recentSales.data?.results.length && (
              <ul className="divide-y divide-slate-100">
                {recentSales.data.results.slice(0, 6).map((sale) => (
                  <li key={sale.id}>
                    <Link to={`/sales/${sale.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-navy">{sale.invoice_number}</p>
                        <p className="truncate text-xs text-slate-500">
                          {formatDateTime(sale.created_at)} · {sale.created_by_username}
                          {sale.customer_name && ` · ${sale.customer_name}`}
                        </p>
                      </div>
                      <span className="font-medium tabular-nums">{formatMoney(sale.total_amount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <Panel
            title="Low stock"
            action={
              <Link to="/inventory" className="link text-xs">
                Inventory
              </Link>
            }
          >
            {stock.isLoading && <LoadingState />}
            {!!stock.error && <ErrorState error={stock.error} onRetry={stock.refetch} />}
            {stock.lowStock?.length === 0 && (
              <EmptyState icon={Boxes} title="Stock levels look fine" message="No active medicine is running low." />
            )}
            {!!stock.lowStock?.length && (
              <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                {stock.lowStock.map((row) => (
                  <li key={row.medicineId} className="flex items-center justify-between gap-3 px-4 py-2">
                    <Link to={`/medicines/${row.medicineId}`} className="truncate hover:text-navy hover:underline">
                      {row.name}
                    </Link>
                    {row.quantity === 0 ? (
                      <Badge tone="red">Out of stock</Badge>
                    ) : (
                      <Badge tone="amber">{row.quantity} left</Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Expiring batches">
            {expiringSoon.isLoading && <LoadingState />}
            {expiringSoon.error && <ErrorState error={expiringSoon.error} onRetry={() => expiringSoon.refetch()} />}
            {expiringSoon.data?.results.length === 0 && (
              <EmptyState
                icon={CalendarClock}
                title="Nothing expiring soon"
                message={`No stocked batch expires in the next ${EXPIRY_WARNING_DAYS} days.`}
              />
            )}
            {!!expiringSoon.data?.results.length && (
              <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                {expiringSoon.data.results.map((batch) => {
                  const days = daysUntil(batch.expiry_date)
                  return (
                    <li key={batch.id} className="flex items-center justify-between gap-3 px-4 py-2">
                      <div className="min-w-0">
                        <p className="truncate">{batch.medicine_name}</p>
                        <p className="text-xs text-slate-500">
                          {batch.batch_number} · {batch.quantity} units
                          {isSuperAdmin(user) && ` · ${batch.branch_code}`}
                        </p>
                      </div>
                      <div className="text-right">
                        <Badge tone="amber">{days === 1 ? '1 day' : `${days} days`}</Badge>
                        <p className="mt-0.5 text-xs text-slate-500">{formatDate(batch.expiry_date)}</p>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  )
}
