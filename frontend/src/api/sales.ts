import type { QueryParams, Sale, SalePayload } from '../types/api'
import { api, getAllPages, getPage } from './client'

export const salesApi = {
  list: (params?: QueryParams) => getPage<Sale>('/sales/', params),
  all: (params?: QueryParams) => getAllPages<Sale>('/sales/', params),
  get: async (id: number) => (await api.get<Sale>(`/sales/${id}/`)).data,
  /** `idempotencyKey` makes a retried submit return the same invoice instead of billing twice. */
  create: async (payload: SalePayload, idempotencyKey: string) =>
    (await api.post<Sale>('/sales/', payload, { headers: { 'Idempotency-Key': idempotencyKey } })).data,
}
