import { useCallback, useEffect, useState, type ReactNode } from 'react'

import { api } from '../api'
import { AuthContext } from '../auth'

import type { User } from '../types'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const refresh = useCallback(() => setAttempt((value) => value + 1), [])

  useEffect(() => {
    let active = true

    void api.me().then(({ user }) => {
      if (active) { setUser(user); setError('') }
    }).catch(() => {
      if (active) setError('Не удалось проверить вход. Проверьте соединение и повторите попытку.')
    }).finally(() => {
      if (active) setLoading(false)
    })

    return () => { active = false }
  }, [attempt])

  useEffect(() => {
    function expired(): void { setUser(null); setError('') }

    window.addEventListener('session-expired', expired)

    return () => window.removeEventListener('session-expired', expired)
  }, [])

  return (
    <AuthContext.Provider value={{ user, setUser, loading, error, refresh }}>
      {children}
    </AuthContext.Provider>
  )
}
