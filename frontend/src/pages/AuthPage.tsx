import { useState, type FormEvent } from 'react'

import { Button, PageTitle, Panel } from '@feedback/ui'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'

import { api } from '../api'
import { useAuth } from '../auth'
import { Alert } from '../components/Alert'

export function AuthPage({ register = false }: { register?: boolean }) {
  const { user, setUser, loading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const state = location.state as { from?: unknown } | null
  const from = typeof state?.from === 'string' && state.from.startsWith('/') && !state.from.startsWith('//')
    ? state.from : '/surveys'

  if (loading) return <p role="status">Проверяем вход...</p>

  if (user) return <Navigate to={from} replace />

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (submitting) return
    setError('')
    setSubmitting(true)

    try {
      const result = register ? await api.register(username.trim(), password) : await api.login(username.trim(), password)

      setUser(result.user)
      navigate(from, { replace: true })
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось войти. Повторите попытку.')
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-page">
      <PageTitle title={register ? 'Регистрация' : 'Вход'}
        description={register ? 'Создайте аккаунт, чтобы участвовать в опросах.' : 'Войдите, чтобы продолжить.'} />
      <Panel>
        <form className="form-stack" onSubmit={submit}>
          <label htmlFor="username">Логин
            <input id="username" name="username" value={username} required minLength={3} maxLength={32}
              pattern="[A-Za-z0-9_]{3,32}" autoComplete="username" disabled={submitting}
              aria-describedby="username-hint" onChange={(event) => setUsername(event.target.value)} />
          </label>
          <small id="username-hint">От 3 до 32 латинских букв, цифр или знаков _.</small>
          <label htmlFor="password">Пароль
            <input id="password" name="password" type="password" value={password} required minLength={8} maxLength={128}
              autoComplete={register ? 'new-password' : 'current-password'} disabled={submitting}
              aria-describedby="password-hint" onChange={(event) => setPassword(event.target.value)} />
          </label>
          <small id="password-hint">От 8 до 128 символов.</small>
          {error && <Alert message={error} />}
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Подождите...' : register ? 'Создать аккаунт' : 'Войти'}
          </Button>
          <Link to={register ? '/login' : '/register'} state={{ from }}>
            {register ? 'Уже есть аккаунт? Войти' : 'Нет аккаунта? Зарегистрироваться'}
          </Link>
        </form>
      </Panel>
    </div>
  )
}
