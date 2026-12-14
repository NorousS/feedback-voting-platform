import { randomBytes } from 'node:crypto'

import express, { type Express, type Request, type Response, type NextFunction } from 'express'

import { checkPassword, currentUser, endSession, hashPassword, startSession } from './auth.js'
import { createStore, type Store } from './data/store.js'

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function fields(value: unknown): Record<string, unknown> {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }

  return {}
}

export function createApp(store: Store = createStore()): Express {
  const app = express()

  app.use(express.json({ limit: '100kb' }))

  // JSON-only writes and an Origin check keep browser requests same-origin.
  app.use('/api', (request, response, next) => {
    const origin = request.get('origin')
    const allowedOrigins = new Set([`${request.protocol}://${request.get('host')}`])

    if (process.env.FRONTEND_ORIGIN) allowedOrigins.add(process.env.FRONTEND_ORIGIN)

    if (process.env.NODE_ENV !== 'production') {
      allowedOrigins.add('http://127.0.0.1:5174')
      allowedOrigins.add('http://localhost:5174')
    }

    if (request.method === 'POST' && origin && !allowedOrigins.has(origin)) {
      response.status(403).json({ error: 'Запрос с другого сайта запрещён' })

      return
    }
    next()
  })

  app.get('/api/auth/me', (request, response) => {
    response.set('Cache-Control', 'no-store').json({ user: currentUser(store, request) ?? null })
  })

  app.post('/api/auth/register', async (request, response) => {
    const { username, password } = fields(request.body)

    if (typeof username !== 'string' || !/^[a-zA-Z0-9_]{3,32}$/.test(username.trim()) ||
        typeof password !== 'string' || password.length < 8 || password.length > 128) {
      response.status(400).json({ error: 'Логин: 3–32 латинские буквы, цифры или _. Пароль: 8–128 символов.' })

      return
    }
    const salt = randomBytes(16).toString('hex')
    const passwordHash = await hashPassword(password, salt)
    const user = store.addUser(username.trim().toLowerCase(), salt, passwordHash)

    if (!user) {
      response.status(409).json({ error: 'Этот логин уже занят' })

      return
    }
    startSession(store, user, request, response)
    response.status(201).json({ user })
  })

  app.post('/api/auth/login', async (request, response) => {
    const { username, password } = fields(request.body)

    if (typeof username !== 'string' || username.length > 32 || typeof password !== 'string' ||
        password.length < 8 || password.length > 128) {
      response.status(400).json({ error: 'Укажите логин и пароль длиной от 8 до 128 символов' })

      return
    }
    const credentials = store.findUser(username.trim())

    if (!credentials || !await checkPassword(password, credentials.salt, credentials.passwordHash)) {
      response.status(401).json({ error: 'Неверный логин или пароль' })

      return
    }
    const user = { id: credentials.id, username: credentials.username }

    startSession(store, user, request, response)
    response.json({ user })
  })

  app.post('/api/auth/logout', (request, response) => {
    endSession(store, request, response)
    response.json({ success: true })
  })

  app.use('/api', (request, response, next) => {
    if (request.method === 'POST' && !currentUser(store, request)) {
      response.status(401).json({ error: 'Для этого действия войдите в аккаунт' })

      return
    }
    next()
  })

  app.get('/api/health', (_request: Request, response: Response) => {
    response.json({ status: 'ok' })
  })

  app.get('/api/surveys', (_request: Request, response: Response) => {
    response.json(store.list())
  })

  app.get('/api/surveys/:id', (request: Request<{ id: string }>, response: Response) => {
    const survey = store.get(request.params.id)

    if (!survey) {
      response.status(404).json({ error: 'Опрос не найден' })

      return
    }
    response.json(survey)
  })

  app.get('/api/surveys/:id/results', (request: Request<{ id: string }>, response: Response) => {
    const results = store.results(request.params.id)

    if (!results) {
      response.status(404).json({ error: 'Опрос не найден' })

      return
    }
    response.json(results)
  })

  app.post('/api/surveys', (request: Request, response: Response) => {
    const { title, description, options } = fields(request.body)

    if (!isText(title) || !Array.isArray(options) || options.length < 2 ||
        options.some((value: unknown) => !isText(value))) {
      response.status(400).json({ error: 'Укажите вопрос и не менее двух вариантов' })

      return
    }
    const survey = store.addSurvey(title.trim(), typeof description === 'string' ? description.trim() : '', options)

    response.status(201).json(survey)
  })

  app.post('/api/surveys/:id/votes', (request: Request<{ id: string }>, response: Response) => {
    if (!store.get(request.params.id)) {
      response.status(404).json({ error: 'Опрос не найден' })

      return
    }
    const { optionId } = fields(request.body)

    if (!isText(optionId) || !store.vote(request.params.id, optionId)) {
      response.status(400).json({ error: 'Неверный вариант ответа' })

      return
    }
    response.status(201).json({ success: true })
  })

  app.get('/api/feedback', (request: Request, response: Response) => {
    if (!currentUser(store, request)) {
      response.status(401).json({ error: 'Для просмотра отзывов войдите в аккаунт' })

      return
    }
    response.set('Cache-Control', 'no-store').json(store.listFeedback())
  })

  app.post('/api/feedback', (request: Request, response: Response) => {
    const { name, message } = fields(request.body)

    if (!isText(message)) {
      response.status(400).json({ error: 'Текст отзыва обязателен' })

      return
    }
    const feedback = store.addFeedback(typeof name === 'string' && name.trim() ? name.trim() : 'Анонимно', message.trim())

    response.status(201).json(feedback)
  })

  app.use((_request: Request, response: Response) => {
    response.status(404).json({ error: 'Маршрут не найден' })
  })

  app.use((error: unknown, _request: Request, response: Response, next: NextFunction) => {
    if (response.headersSent) {
      next(error)

      return
    }

    if (error instanceof SyntaxError) {
      response.status(400).json({ error: 'Некорректный JSON' })

      return
    }
    response.status(500).json({ error: 'Внутренняя ошибка сервера' })
  })

  return app
}
