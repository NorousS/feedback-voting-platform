import { useEffect, useState } from 'react'

import { NavLink, Outlet } from 'react-router-dom'

import { api } from '../api'
import { useAuth } from '../auth'

type Theme = 'light' | 'dark'

function getSavedTheme(): Theme {
  if (typeof window === 'undefined') return 'light'

  try {
    return window.localStorage.getItem('feedback-theme') === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

export function Layout() {
  const { user, setUser, loading } = useAuth()
  const [logoutError, setLogoutError] = useState('')
  const [loggingOut, setLoggingOut] = useState(false)
  const [theme, setTheme] = useState<Theme>(getSavedTheme)

  useEffect(() => {
    try {
      window.localStorage.setItem('feedback-theme', theme)
    } catch {
      // Настройка продолжит работать, даже если localStorage недоступен
    }
  }, [theme])

  async function logout(): Promise<void> {
    setLoggingOut(true)
    setLogoutError('')

    try {
      await api.logout()
      setUser(null)
    } catch {
      setLogoutError('Не удалось выйти. Попробуйте ещё раз.')
    } finally {
      setLoggingOut(false)
    }
  }

  function toggleTheme(): void {
    setTheme((current) => current === 'light' ? 'dark' : 'light')
  }

  return (
    <div className="app-shell" data-theme={theme}>
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/" className="brand">Feedback<span>Hub</span></NavLink>
          <nav aria-label="Основная навигация">
            <NavLink to="/" end>Главная</NavLink>
            <NavLink to="/surveys">Опросы</NavLink>
            <NavLink to="/feedback">Отзывы</NavLink>
            <NavLink to="/about">О проекте</NavLink>
          </nav>
          <div className="auth-actions">
            {loading ? <span role="status">Проверяем вход...</span> : user ? (
              <>
                <span className="username">{user.username}</span>
                <button type="button" className="theme-toggle" onClick={() => { void logout() }} disabled={loggingOut}>
                  {loggingOut ? 'Выходим...' : 'Выйти'}
                </button>
              </>
            ) : <><NavLink to="/login">Войти</NavLink><NavLink to="/register">Регистрация</NavLink></>}
          </div>
          <button
            className="theme-toggle"
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'light' ? 'Включить тёмную тему' : 'Включить светлую тему'}
            aria-pressed={theme === 'dark'}
          >
            <span aria-hidden="true">{theme === 'light' ? '☾' : '☀'}</span>
            {theme === 'light' ? 'Тёмная тема' : 'Светлая тема'}
          </button>
        </div>
      </header>
      <main className="container">{logoutError && <p className="alert" role="alert">{logoutError}</p>}<Outlet /></main>
      <footer className="footer">Курсовой проект · Node.js + React 19 + TypeScript</footer>
    </div>
  )
}
