import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { api } from './api'
import { App } from './App'

import type { Survey } from './types'

let survey: Survey

beforeEach(() => {
  vi.restoreAllMocks()
  vi.spyOn(api, 'me').mockResolvedValue({ user: { id: 'student-id', username: 'student' } })
  survey = {
    id: 'demo', title: 'Какой формат выбрать?', description: 'Опрос для команды',
    options: [{ id: 'a', text: 'Онлайн', votes: 0 }, { id: 'b', text: 'Очно', votes: 0 }]
  }
  vi.spyOn(api, 'listSurveys').mockResolvedValue([{ ...survey, totalVotes: 0 }])
  vi.spyOn(api, 'getSurvey').mockResolvedValue(survey)
  vi.spyOn(api, 'vote').mockImplementation(async (_id: string, optionId: string) => {
    const option = survey.options.find((item) => item.id === optionId)

    if (!option) throw new Error('Вариант отсутствует')
    option.votes += 1

    return { success: true }
  })
  vi.spyOn(api, 'getResults').mockImplementation(async () => {
    const totalVotes = survey.options.reduce((total, option) => total + option.votes, 0)

    return {
      ...survey, totalVotes,
      options: survey.options.map((option) => ({ ...option, percent: totalVotes === 0 ? 0 : Math.round(option.votes / totalVotes * 100) }))
    }
  })
})

function open(path: string): void {
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
}

describe('UC-01: интерфейс голосования', () => {
  it('opens a survey, validates selection, sends a vote and shows the chart', async () => {
    open('/surveys')
    fireEvent.click(await screen.findByRole('link', { name: 'Проголосовать' }))
    await screen.findByRole('radio', { name: 'Онлайн' })
    fireEvent.click(screen.getByRole('button', { name: 'Проголосовать' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Сначала выберите вариант ответа')
    expect(api.vote).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('radio', { name: 'Онлайн' }))
    fireEvent.click(screen.getByRole('button', { name: 'Проголосовать' }))
    await screen.findByRole('heading', { name: 'Результаты опроса' })
    expect(api.vote).toHaveBeenCalledExactlyOnceWith('demo', 'a')
    expect(await screen.findByRole('meter', { name: 'Онлайн' })).toHaveAttribute('aria-valuenow', '100')
    expect(screen.getByRole('meter', { name: 'Очно' })).toHaveAttribute('aria-valuenow', '0')
    expect(screen.getByText('1 голосов')).toBeInTheDocument()
  })

  it('keeps selection and lets the visitor retry when sending fails', async () => {
    vi.mocked(api.vote).mockRejectedValueOnce(new Error('API offline'))
    open('/surveys/demo')
    fireEvent.click(await screen.findByRole('radio', { name: 'Очно' }))
    fireEvent.click(screen.getByRole('button', { name: 'Проголосовать' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось сохранить голос')
    expect(screen.getByRole('radio', { name: 'Очно' })).toBeChecked()
    expect(screen.getByRole('button', { name: 'Проголосовать' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Проголосовать' }))
    expect(await screen.findByRole('meter', { name: 'Очно' })).toHaveAttribute('aria-valuenow', '100')
  })

  it('disables submission while the request is pending', async () => {
    vi.mocked(api.vote).mockReturnValue(new Promise<{ success: boolean }>(() => {}))
    open('/surveys/demo')
    fireEvent.click(await screen.findByRole('radio', { name: 'Онлайн' }))
    fireEvent.click(screen.getByRole('button', { name: 'Проголосовать' }))
    expect(screen.getByRole('button', { name: 'Отправка...' })).toBeDisabled()
    expect(api.vote).toHaveBeenCalledOnce()
  })

  it('shows a missing survey message', async () => {
    vi.mocked(api.getSurvey).mockRejectedValue(new Error('404'))
    open('/surveys/missing')
    expect(await screen.findByRole('alert')).toHaveTextContent('Опрос не найден')
    expect(screen.queryByRole('button', { name: 'Проголосовать' })).not.toBeInTheDocument()
  })

  it('shows an API error on the list', async () => {
    vi.mocked(api.listSurveys).mockRejectedValue(new Error('offline'))
    open('/surveys')
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить опросы')
  })

  it('opens results by a direct link with zero votes', async () => {
    open('/surveys/demo/results')
    expect(await screen.findByRole('meter', { name: 'Онлайн' })).toHaveAttribute('aria-valuenow', '0')
  })

  it('handles unavailable results', async () => {
    vi.mocked(api.getResults).mockRejectedValue(new Error('offline'))
    open('/surveys/demo/results')
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить результаты')
    await waitFor(() => expect(screen.queryByRole('figure')).not.toBeInTheDocument())
  })
})
