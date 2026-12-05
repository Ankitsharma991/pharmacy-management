import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'
import type { Paginated, QueryParams } from '../types/api'

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1'
const REFRESH_KEY = 'rxdesk.refresh'

/**
 * Token storage: the short-lived access token only lives in memory. The
 * refresh token is kept in localStorage so a page reload doesn't log the user
 * out; it is removed on logout or when the backend rejects it.
 */
let accessToken: string | null = null

export const tokens = {
  getRefresh: () => localStorage.getItem(REFRESH_KEY),
  set(access: string, refresh?: string) {
    accessToken = access
    if (refresh) localStorage.setItem(REFRESH_KEY, refresh)
  },
  clear() {
    accessToken = null
    localStorage.removeItem(REFRESH_KEY)
  },
}

export const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`
  return config
})

// Several requests can fail with 401 at once; they all wait on one refresh.
let pendingRefresh: Promise<string> | null = null

export function refreshAccessToken(): Promise<string> {
  const refresh = tokens.getRefresh()
  if (!refresh) return Promise.reject(new Error('No refresh token'))

  pendingRefresh ??= axios
    .post<{ access: string }>(`${BASE_URL}/auth/refresh/`, { refresh })
    .then(({ data }) => {
      tokens.set(data.access)
      return data.access
    })
    .finally(() => {
      pendingRefresh = null
    })
  return pendingRefresh
}

let handleSessionExpired = () => {}

export function onSessionExpired(handler: () => void) {
  handleSessionExpired = handler
}

type RetryableRequest = InternalAxiosRequestConfig & { _retried?: boolean }

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const request = error.config as RetryableRequest | undefined
    const isLogin = request?.url?.includes('/auth/login')

    if (error.response?.status === 401 && request && !request._retried && !isLogin) {
      request._retried = true
      try {
        // If another request already refreshed while this one was in flight, reuse that token.
        const sentWith = request.headers.Authorization
        const access =
          accessToken && sentWith !== `Bearer ${accessToken}` ? accessToken : await refreshAccessToken()
        request.headers.Authorization = `Bearer ${access}`
        return api(request)
      } catch {
        tokens.clear()
        handleSessionExpired()
      }
    }
    return Promise.reject(error)
  },
)

export function cleanParams(params: QueryParams = {}): QueryParams {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== ''),
  )
}

export async function getPage<T>(url: string, params?: QueryParams) {
  const { data } = await api.get<Paginated<T>>(url, { params: cleanParams(params) })
  return data
}

/**
 * Walks every page of a list endpoint. The backend uses a fixed page size of
 * 20, so this is only used where a complete set is genuinely needed
 * (dropdowns, dashboard totals, a medicine's batches).
 */
export async function getAllPages<T>(url: string, params?: QueryParams): Promise<T[]> {
  const results: T[] = []
  let page = 1
  for (;;) {
    const data = await getPage<T>(url, { ...params, page })
    results.push(...data.results)
    if (!data.next) return results
    page += 1
  }
}
