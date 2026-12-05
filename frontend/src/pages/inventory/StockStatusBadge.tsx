import { Badge } from '../../components/common/Badge'
import type { Batch } from '../../types/api'
import { STOCK_STATUS, batchStatus } from '../../utils/stock'

export function StockStatusBadge({ batch }: { batch: Batch }) {
  const { label, tone } = STOCK_STATUS[batchStatus(batch)]
  return <Badge tone={tone}>{label}</Badge>
}
