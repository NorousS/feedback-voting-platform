import type { Feedback, Survey, SurveyResults, SurveySummary, User } from './types'

type RequestOptions = { method?: 'GET' | 'POST', body?: object }

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method: options.method ?? 'GET',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: options.body ? JSON.stringify(options.body) : undefined
  })

  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth/') && typeof window !== 'undefined') {
      window.dispatchEvent(new Event('session-expired'))
    }
    const body = await response.json().catch(() => null) as { error?: string } | null

    throw new Error(body?.error ?? `Ошибка сервера (${response.status})`)
  }

  return response.json() as Promise<T>
}

export const api = {
  me(): Promise<{ user: User | null }> {
    return request('/auth/me')
  },
  login(username: string, password: string): Promise<{ user: User }> {
    return request('/auth/login', { method: 'POST', body: { username, password } })
  },
  register(username: string, password: string): Promise<{ user: User }> {
    return request('/auth/register', { method: 'POST', body: { username, password } })
  },
  logout(): Promise<{ success: boolean }> {
    return request('/auth/logout', { method: 'POST' })
  },
  listSurveys(): Promise<SurveySummary[]> {
    return request('/surveys')
  },
  getSurvey(id: string): Promise<Survey> {
    return request(`/surveys/${id}`)
  },
  getResults(id: string): Promise<SurveyResults> {
    return request(`/surveys/${id}/results`)
  },
  vote(id: string, optionId: string): Promise<{ success: boolean }> {
    return request(`/surveys/${id}/votes`, { method: 'POST', body: { optionId } })
  },
  addSurvey(title: string, description: string, options: string[]): Promise<Survey> {
    return request('/surveys', { method: 'POST', body: { title, description, options } })
  },
  listFeedback(): Promise<Feedback[]> {
    return request('/feedback')
  },
  addFeedback(name: string, message: string): Promise<Feedback> {
    return request('/feedback', { method: 'POST', body: { name, message } })
  }
}
