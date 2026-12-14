import type { ReactNode } from 'react'

import { Button, Panel } from '@feedback/ui'
import { Navigate, useLocation } from 'react-router-dom'

import { useAuth } from '../auth'

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading, error, refresh } = useAuth()
  const location = useLocation()

  if (loading) return <p role="status">Проверяем вход...</p>

  if (error && !user) return (
    <Panel>
      <p role="alert">{error}</p>
      <Button onClick={refresh}>Повторить</Button>
    </Panel>
  )

  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />

  return children
}
