import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { api } from './api'
import { App } from './App'

const user = { id: 'student-id', username: 'student' }

beforeEach(() => {
  vi.restoreAllMocks()
  vi.spyOn(api, 'me').mockResolvedValue({ user: null })
  vi.spyOn(api, 'listSurveys').mockResolvedValue([])
})

function open(path: string): void {
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
}

function fill(): void {
  fireEvent.change(screen.getByLabelText('Логин'), { target: { value: 'student' } })
  fireEvent.change(screen.getByLabelText('Пароль'), { target: { value: 'study-pass-123' } })
}

describe('Вход и регистрация', () => {
  it('направляет гостя на регистрацию и возвращает к созданию опроса', async () => {
    const register = vi.spyOn(api, 'register').mockResolvedValue({ user })

    open('/surveys/new')
    fireEvent.click(await screen.findByRole('link', { name: 'Нет аккаунта? Зарегистрироваться' }))
    await screen.findByRole('heading', { name: 'Регистрация' })
    fill()
    fireEvent.click(screen.getByRole('button', { name: 'Создать аккаунт' }))
    expect(await screen.findByRole('heading', { name: 'Новый опрос' })).toBeInTheDocument()
    expect(register).toHaveBeenCalledExactlyOnceWith('student', 'study-pass-123')
    expect(screen.getByText('student')).toBeInTheDocument()
  })

  it('показывает ошибку входа и разрешает повторную попытку', async () => {
    const login = vi.spyOn(api, 'login').mockRejectedValueOnce(new Error('Неверный логин или пароль'))
      .mockResolvedValue({ user })

    open('/login')
    await screen.findByLabelText('Логин')
    fill()
    fireEvent.click(screen.getByRole('button', { name: 'Войти' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Неверный логин или пароль')
    fireEvent.click(screen.getByRole('button', { name: 'Войти' }))
    expect(await screen.findByRole('heading', { name: 'Опросы' })).toBeInTheDocument()
    expect(login).toHaveBeenCalledTimes(2)
  })

  it('восстанавливает вход через API и закрывает форму после выхода', async () => {
    vi.mocked(api.me).mockResolvedValue({ user })
    vi.spyOn(api, 'logout').mockResolvedValue({ success: true })
    open('/surveys/new')
    await screen.findByRole('heading', { name: 'Новый опрос' })
    fireEvent.click(screen.getByRole('button', { name: 'Выйти' }))
    expect(await screen.findByRole('heading', { name: 'Вход' })).toBeInTheDocument()
    expect(api.logout).toHaveBeenCalledOnce()
  })

  it('не принимает сетевую ошибку проверки сессии за выход и позволяет повторить запрос', async () => {
    vi.mocked(api.me).mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ user })
    open('/surveys/new')
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось проверить вход')
    fireEvent.click(screen.getByRole('button', { name: 'Повторить' }))
    expect(await screen.findByRole('heading', { name: 'Новый опрос' })).toBeInTheDocument()
  })
})
