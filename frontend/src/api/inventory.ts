import type {
  Batch,
  QueryParams,
  StockAdjustmentPayload,
  StockInPayload,
  StockMovement,
} from '../types/api'
import { api, getAllPages, getPage } from './client'

export const inventoryApi = {
  list: (params?: QueryParams) => getPage<Batch>('/inventory/', params),
  all: (params?: QueryParams) => getAllPages<Batch>('/inventory/', params),
  stockIn: async (payload: StockInPayload) => (await api.post<Batch>('/inventory/stock-in/', payload)).data,
  adjust: async (payload: StockAdjustmentPayload) =>
    (await api.post<Batch>('/inventory/adjustments/', payload)).data,
  movements: (params?: QueryParams) => getPage<StockMovement>('/inventory/movements/', params),
}
