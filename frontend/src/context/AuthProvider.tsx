import { useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as authApi from '../api/auth'
import { onSessionExpired, refreshAccessToken, tokens } from '../api/client'
import { useToast } from '../hooks/useToast'
import type { User } from '../types/api'
import { AuthContext, type AuthStatus } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [user, setUser] = useState<User | null>(null)
  const [status, setStatus] = useState<AuthStatus>(() => (tokens.getRefresh() ? 'checking' : 'anonymous'))

  const resetSession = useCallback(
    (nextStatus: AuthStatus) => {
      setUser(null)
      setStatus(nextStatus)
      queryClient.clear()
    },
    [queryClient],
  )

  useEffect(() => {
    onSessionExpired(() => {
      resetSession('anonymous')
      toast.info('Your session has expired. Please sign in again.')
    })
  }, [resetSession, toast])

  // After a reload only the refresh token survives; use it to restore the session.
  useEffect(() => {
    if (!tokens.getRefresh()) return
    refreshAccessToken()
      .then(authApi.fetchMe)
      .then((me) => {
        setUser(me)
        setStatus('authenticated')
      })
      .catch((error) => {
        if (axios.isAxiosError(error) && error.response?.status === 401) tokens.clear()
        setStatus('anonymous')
      })
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    await authApi.login(username, password)
    const me = await authApi.fetchMe()
    setUser(me)
    setStatus('authenticated')
  }, [])

  const logout = useCallback(() => {
    authApi.logout()
    resetSession('signed-out')
  }, [resetSession])

  const value = useMemo(() => ({ user, status, login, logout }), [user, status, login, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
