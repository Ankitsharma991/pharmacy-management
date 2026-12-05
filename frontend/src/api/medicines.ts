import type { Category, Medicine, MedicinePayload, QueryParams } from '../types/api'
import { api, getAllPages, getPage } from './client'

export const medicinesApi = {
  list: (params?: QueryParams) => getPage<Medicine>('/medicines/', params),
  all: (params?: QueryParams) => getAllPages<Medicine>('/medicines/', params),
  get: async (id: number) => (await api.get<Medicine>(`/medicines/${id}/`)).data,
  create: async (payload: MedicinePayload) => (await api.post<Medicine>('/medicines/', payload)).data,
  update: async (id: number, payload: MedicinePayload) =>
    (await api.patch<Medicine>(`/medicines/${id}/`, payload)).data,
  /**
   * The backend deletes a medicine with no history (204) and deactivates one
   * that has stock or sales history (200), so report which happened.
   */
  remove: async (id: number) => {
    const response = await api.delete(`/medicines/${id}/`)
    return { deactivated: response.status === 200 }
  },
}

// Categories are not paginated by the backend.
export const categoriesApi = {
  list: async () => (await api.get<Category[]>('/categories/')).data,
  create: async (payload: { name: string; description?: string }) =>
    (await api.post<Category>('/categories/', payload)).data,
  update: async (id: number, payload: { name?: string; description?: string }) =>
    (await api.patch<Category>(`/categories/${id}/`, payload)).data,
}
