import type { Batch } from '../../types/api'
import { toCents } from '../../utils/format'

export interface LineEstimate {
  available: number
  totalCents: number
  /** Unit prices of the batches the quantity would be taken from. */
  unitPrices: string[]
}

/**
 * Mirrors the backend's FEFO allocation (earliest expiry first) so the cashier
 * sees a realistic price before submitting. The server recalculates
 * everything; this is only a preview.
 */
export function estimateLine(sellableBatches: Batch[], quantity: number): LineEstimate {
  const batches = [...sellableBatches].sort(
    (a, b) => a.expiry_date.localeCompare(b.expiry_date) || a.id - b.id,
  )
  const available = batches.reduce((sum, batch) => sum + batch.quantity, 0)

  let remaining = Math.max(0, quantity)
  let totalCents = 0
  const unitPrices: string[] = []
  for (const batch of batches) {
    if (remaining === 0) break
    const take = Math.min(remaining, batch.quantity)
    totalCents += toCents(batch.unit_price) * take
    if (!unitPrices.includes(batch.unit_price)) unitPrices.push(batch.unit_price)
    remaining -= take
  }

  return { available, totalCents, unitPrices }
}

export function newIdempotencyKey() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // randomUUID is only available in secure contexts (https / localhost).
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
