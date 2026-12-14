import { createContext, useContext } from 'react'

import type { User } from './types'

export type AuthState = {
  user: User | null
  loading: boolean
  error: string
  refresh: () => void
  setUser: (user: User | null) => void
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const value = useContext(AuthContext)

  if (!value) throw new Error('AuthProvider отсутствует')

  return value
}
