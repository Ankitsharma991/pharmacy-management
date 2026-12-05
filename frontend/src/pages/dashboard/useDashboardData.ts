import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { inventoryApi } from '../../api/inventory'
import { medicinesApi } from '../../api/medicines'
import { salesApi } from '../../api/sales'
import { useMedicineOptions } from '../../hooks/useReferenceData'
import { addDays, isSameLocalDay, toCents, toISODate } from '../../utils/format'
import { EXPIRY_WARNING_DAYS, LOW_STOCK_THRESHOLD } from '../../utils/stock'

/*
 * There is no dashboard endpoint, so every number here is derived from the
 * regular list endpoints. All of them are already scoped to the user's branch
 * by the backend (super admins see every branch).
 */

export interface LowStockRow {
  medicineId: number
  name: string
  quantity: number
}

export function useDashboardData() {
  const [today] = useState(() => new Date())

  const activeMedicines = useQuery({
    queryKey: ['dashboard', 'active-medicines'],
    queryFn: () => medicinesApi.list({ is_active: true }),
  })

  // Every batch that can actually be sold: not expired and not empty.
  const sellableBatches = useQuery({
    queryKey: ['dashboard', 'sellable-batches'],
    queryFn: () => inventoryApi.all({ expired: false, in_stock: true }),
  })

  const medicineOptions = useMedicineOptions(true)

  const expiringSoon = useQuery({
    queryKey: ['dashboard', 'expiring'],
    queryFn: () =>
      inventoryApi.list({
        expired: false,
        in_stock: true,
        // `expires_before` is exclusive, so +1 day includes the last warning day.
        expires_before: toISODate(addDays(today, EXPIRY_WARNING_DAYS + 1)),
        ordering: 'expiry_date',
      }),
  })

  const expiredOnShelf = useQuery({
    queryKey: ['dashboard', 'expired-on-shelf'],
    queryFn: () => inventoryApi.list({ expired: true, in_stock: true }),
  })

  // The backend filters dates in its own timezone, so fetch from yesterday and
  // keep only the invoices created on the user's local "today".
  const todaysSales = useQuery({
    queryKey: ['dashboard', 'todays-sales', toISODate(today)],
    queryFn: async () => {
      const sales = await salesApi.all({ date_from: toISODate(addDays(today, -1)) })
      const todays = sales.filter((sale) => isSameLocalDay(sale.created_at, today))
      return {
        count: todays.length,
        revenueCents: todays.reduce((sum, sale) => sum + toCents(sale.total_amount), 0),
      }
    },
  })

  const recentSales = useQuery({
    queryKey: ['dashboard', 'recent-sales'],
    queryFn: () => salesApi.list(),
  })

  let totalUnits: number | undefined
  let lowStock: LowStockRow[] | undefined
  if (sellableBatches.data && medicineOptions.data) {
    const perMedicine = new Map<number, number>()
    for (const batch of sellableBatches.data) {
      perMedicine.set(batch.medicine, (perMedicine.get(batch.medicine) ?? 0) + batch.quantity)
    }
    totalUnits = sellableBatches.data.reduce((sum, batch) => sum + batch.quantity, 0)
    lowStock = medicineOptions.data
      .map((medicine) => ({
        medicineId: medicine.id,
        name: medicine.name,
        quantity: perMedicine.get(medicine.id) ?? 0,
      }))
      .filter((row) => row.quantity <= LOW_STOCK_THRESHOLD)
      .sort((a, b) => a.quantity - b.quantity || a.name.localeCompare(b.name))
  }

  return {
    activeMedicines,
    stock: {
      isLoading: sellableBatches.isLoading || medicineOptions.isLoading,
      error: sellableBatches.error ?? medicineOptions.error,
      refetch: () => {
        sellableBatches.refetch()
        medicineOptions.refetch()
      },
      totalUnits,
      lowStock,
    },
    expiringSoon,
    expiredOnShelf,
    todaysSales,
    recentSales,
  }
}
