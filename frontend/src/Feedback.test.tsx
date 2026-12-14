import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { api } from './api'
import { FeedbackPage } from './pages/FeedbackPage'

import type { Feedback } from './types'

const previous: Feedback = {
  id: 'old', name: 'Студент', message: 'Удобные опросы', createdAt: '2026-12-10T12:00:00.000Z'
}
const created: Feedback = {
  id: 'new', name: 'Анонимно', message: 'Добавьте экспорт', createdAt: '2026-12-11T12:00:00.000Z'
}

beforeEach(() => {
  vi.restoreAllMocks()
  vi.spyOn(api, 'listFeedback').mockResolvedValue([previous])
  vi.spyOn(api, 'addFeedback').mockResolvedValue(created)
})

function send(message: string = created.message): void {
  fireEvent.change(screen.getByLabelText('Ваш отзыв'), { target: { value: message } })
  fireEvent.click(screen.getByRole('button', { name: 'Отправить отзыв' }))
}

describe('Отзывы пользователей', () => {
  it('показывает сохранённые имя, текст и дату, затем новый отзыв без перезагрузки', async () => {
    render(<FeedbackPage />)
    expect(await screen.findByText(previous.message)).toBeInTheDocument()
    expect(screen.getByText('Студент')).toBeInTheDocument()
    expect(screen.getByText(/10 дек/).closest('time')).toHaveAttribute('dateTime', previous.createdAt)
    send()
    expect(await screen.findByText(created.message)).toBeInTheDocument()
    expect(screen.getByText('Спасибо! Ваш отзыв принят.')).toBeInTheDocument()
    expect(screen.getByLabelText('Ваш отзыв')).toHaveValue('')
    const list: HTMLElement = screen.getByRole('list')

    expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent(created.message)
    expect(api.addFeedback).toHaveBeenCalledExactlyOnceWith('', created.message)
  })

  it('обрабатывает пустой список и не отправляет пробелы вместо текста', async () => {
    vi.mocked(api.listFeedback).mockResolvedValue([])
    render(<FeedbackPage />)
    expect(await screen.findByText('Пока нет отзывов. Оставьте первый!')).toBeInTheDocument()
    send('   ')
    expect(screen.getByRole('alert')).toHaveTextContent('Введите отзыв')
    expect(api.addFeedback).not.toHaveBeenCalled()
  })

  it('сохраняет ввод при ошибке отправки и разрешает повторную попытку', async () => {
    vi.mocked(api.addFeedback).mockRejectedValueOnce(new Error('offline')).mockResolvedValue(created)
    render(<FeedbackPage />)
    await screen.findByText(previous.message)
    send()
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось отправить отзыв')
    expect(screen.getByLabelText('Ваш отзыв')).toHaveValue(created.message)
    fireEvent.click(screen.getByRole('button', { name: 'Отправить отзыв' }))
    expect(await screen.findByText(created.message)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('повторно загружает список после сетевой ошибки', async () => {
    vi.mocked(api.listFeedback).mockRejectedValueOnce(new Error('offline')).mockResolvedValue([previous])
    render(<FeedbackPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить отзывы')
    fireEvent.click(screen.getByRole('button', { name: 'Повторить загрузку' }))
    expect(await screen.findByText(previous.message)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('блокирует повторную отправку до завершения запроса', async () => {
    let resolve: (value: Feedback) => void = () => {}

    vi.mocked(api.addFeedback).mockReturnValue(new Promise<Feedback>((done) => { resolve = done }))
    render(<FeedbackPage />)
    await screen.findByText(previous.message)
    send()
    expect(screen.getByRole('button', { name: 'Отправка...' })).toBeDisabled()
    expect(screen.getByLabelText('Ваш отзыв')).toBeDisabled()
    fireEvent.submit(screen.getByLabelText('Ваш отзыв').closest('form') as HTMLFormElement)
    expect(api.addFeedback).toHaveBeenCalledOnce()
    await act(async () => { resolve(created) })
    expect(await screen.findByText(created.message)).toBeInTheDocument()
  })

  it('не теряет новый отзыв, если начальная загрузка списка завершилась позже отправки', async () => {
    let resolve: (value: Feedback[]) => void = () => {}

    vi.mocked(api.listFeedback).mockReturnValue(new Promise<Feedback[]>((done) => { resolve = done }))
    render(<FeedbackPage />)
    expect(screen.getByRole('status')).toHaveTextContent('Загружаем отзывы')
    send()
    await screen.findByText(created.message)
    await act(async () => { resolve([created, previous]) })
    expect(screen.getAllByText(created.message)).toHaveLength(1)
    expect(screen.getByText(previous.message)).toBeInTheDocument()
  })

  it('выводит пользовательскую разметку как текст и сохраняет запись после повторного открытия страницы', async () => {
    const entry: Feedback = { ...previous, message: '<img src=x onerror=alert(1)>', name: '<script>test</script>' }

    vi.mocked(api.listFeedback).mockResolvedValue([entry])
    const view = render(<FeedbackPage />)

    expect(await screen.findByText(entry.message)).toBeInTheDocument()
    expect(screen.getByText(entry.name)).toBeInTheDocument()
    expect(view.container.querySelector('img, script')).toBeNull()
    view.unmount()
    render(<FeedbackPage />)
    expect(await screen.findByText(entry.message)).toBeInTheDocument()
    expect(api.listFeedback).toHaveBeenCalledTimes(2)
  })
})
