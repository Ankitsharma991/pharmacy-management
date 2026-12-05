import axios from 'axios'
import type { TokenPair, User } from '../types/api'
import { api, tokens } from './client'

export async function login(username: string, password: string) {
  const { data } = await api.post<TokenPair>('/auth/login/', { username, password })
  tokens.set(data.access, data.refresh)
}

export async function fetchMe() {
  const { data } = await api.get<User>('/auth/me/')
  return data
}

export function logout() {
  // The backend has no token blacklist endpoint, so logging out is client-side.
  tokens.clear()
}

export function isInvalidCredentials(error: unknown) {
  return axios.isAxiosError(error) && error.response?.status === 401
}
