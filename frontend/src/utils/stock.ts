import type { Batch } from '../types/api'
import type { BadgeTone } from '../components/common/Badge'
import { daysUntil } from './format'

// The backend has no low-stock threshold; these are UI conventions.
export const LOW_STOCK_THRESHOLD = 10
export const EXPIRY_WARNING_DAYS = 30

export type StockStatus = 'expired' | 'out' | 'expiring' | 'low' | 'ok'

export const STOCK_STATUS: Record<StockStatus, { label: string; tone: BadgeTone }> = {
  expired: { label: 'Expired', tone: 'red' },
  out: { label: 'Out of stock', tone: 'neutral' },
  expiring: { label: 'Expiring soon', tone: 'amber' },
  low: { label: 'Low stock', tone: 'amber' },
  ok: { label: 'In stock', tone: 'green' },
}

export function batchStatus(batch: Batch): StockStatus {
  if (batch.is_expired) return 'expired'
  if (batch.quantity === 0) return 'out'
  if (daysUntil(batch.expiry_date) <= EXPIRY_WARNING_DAYS) return 'expiring'
  if (batch.quantity <= LOW_STOCK_THRESHOLD) return 'low'
  return 'ok'
}
