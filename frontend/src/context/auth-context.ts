import { createContext } from 'react'
import type { User } from '../types/api'

/**
 * `signed-out` means the user logged out on purpose. Unlike `anonymous`
 * (never logged in, or session expired) the login page should not send the
 * next person back to wherever the previous user was.
 */
export type AuthStatus = 'checking' | 'authenticated' | 'anonymous' | 'signed-out'

export interface AuthContextValue {
  user: User | null
  status: AuthStatus
  login: (username: string, password: string) => Promise<void>
  logout: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
