import type { QueryParams, User, UserPayload } from '../types/api'
import { api, getPage } from './client'

export const usersApi = {
  list: (params?: QueryParams) => getPage<User>('/users/', params),
  create: async (payload: UserPayload) => (await api.post<User>('/users/', payload)).data,
  update: async (id: number, payload: UserPayload) => (await api.patch<User>(`/users/${id}/`, payload)).data,
}
