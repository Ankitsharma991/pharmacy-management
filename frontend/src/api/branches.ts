import type { Branch, BranchPayload, QueryParams } from '../types/api'
import { api, getAllPages, getPage } from './client'

export const branchesApi = {
  list: (params?: QueryParams) => getPage<Branch>('/branches/', params),
  all: (params?: QueryParams) => getAllPages<Branch>('/branches/', params),
  get: async (id: number) => (await api.get<Branch>(`/branches/${id}/`)).data,
  create: async (payload: BranchPayload) => (await api.post<Branch>('/branches/', payload)).data,
  update: async (id: number, payload: BranchPayload) =>
    (await api.patch<Branch>(`/branches/${id}/`, payload)).data,
}
