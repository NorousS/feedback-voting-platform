import { useEffect, useState, type FormEvent, type ReactElement } from 'react'

import { Button, PageTitle, Panel } from '@feedback/ui'

import { api } from '../api'
import { Alert } from '../components/Alert'

import type { Feedback } from '../types'

const dateFormat: Intl.DateTimeFormat = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'medium', timeStyle: 'short'
})

// A slow initial GET must not replace a review just created by POST.
function mergeFeedback(current: Feedback[], received: Feedback[]): Feedback[] {
  const entries: Map<string, Feedback> = new Map(
    [...current, ...received].map((entry: Feedback) => [entry.id, entry])
  )

  return [...entries.values()].sort((left: Feedback, right: Feedback) => right.createdAt.localeCompare(left.createdAt))
}

export function FeedbackPage(): ReactElement {
  const [entries, setEntries] = useState<Feedback[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const [loadError, setLoadError] = useState<string>('')
  const [attempt, setAttempt] = useState<number>(0)
  const [submitting, setSubmitting] = useState<boolean>(false)
  const [name, setName] = useState<string>('')
  const [message, setMessage] = useState<string>('')
  const [status, setStatus] = useState<string>('')
  const [error, setError] = useState<string>('')

  useEffect(() => {
    let active: boolean = true

    void api.listFeedback().then((received: Feedback[]) => {
      if (active) setEntries((current: Feedback[]) => mergeFeedback(current, received))
    }).catch(() => {
      if (active) setLoadError('Не удалось загрузить отзывы. Попробуйте ещё раз.')
    }).finally(() => {
      if (active) setLoading(false)
    })

    return () => { active = false }
  }, [attempt])

  function retry(): void {
    setLoadError('')
    setLoading(true)
    setAttempt((current: number) => current + 1)
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (submitting) return
    setError('')
    setStatus('')

    if (!message.trim()) {
      setError('Введите отзыв')

      return
    }
    setSubmitting(true)

    try {
      const created: Feedback = await api.addFeedback(name, message)

      setEntries((current: Feedback[]) => mergeFeedback([created, ...current], []))
      setStatus('Спасибо! Ваш отзыв принят.')
      setMessage('')
    } catch {
      setError('Не удалось отправить отзыв. Текст сохранён — попробуйте ещё раз.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <PageTitle title="Обратная связь" description="Напишите, что можно улучшить в проекте. Отзывы видны вошедшим пользователям." />
      <Panel>
        <form className="form-stack" onSubmit={submit}>
          <label>Ваше имя
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Необязательно" disabled={submitting} />
          </label>
          <label>Ваш отзыв
            <textarea rows={5} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Ваше мнение..." disabled={submitting} />
          </label>
          {error && <Alert message={error} />}
          {status && <p className="success" role="status">{status}</p>}
          <Button type="submit" disabled={submitting}>{submitting ? 'Отправка...' : 'Отправить отзыв'}</Button>
        </form>
      </Panel>
      <section className="feedback-section" aria-labelledby="feedback-heading">
        <h2 id="feedback-heading">Отзывы пользователей</h2>
        {loading && <p role="status">Загружаем отзывы...</p>}
        {loadError && (
          <>
            <Alert message={loadError} />
            <Button type="button" variant="secondary" onClick={retry}>Повторить загрузку</Button>
          </>
        )}
        {!loading && !loadError && entries.length === 0 && <p>Пока нет отзывов. Оставьте первый!</p>}
        <ul className="feedback-list">
          {entries.map((entry: Feedback) => (
            <li key={entry.id}>
              <article className="feedback-card">
                <header className="feedback-meta">
                  <strong>{entry.name}</strong>
                  <time dateTime={entry.createdAt}>{dateFormat.format(new Date(entry.createdAt))}</time>
                </header>
                <p className="feedback-message">{entry.message}</p>
              </article>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
