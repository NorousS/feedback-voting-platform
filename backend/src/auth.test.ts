import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import request from 'supertest'
import { afterEach, describe, expect, it } from 'vitest'

import { createApp } from './app.js'
import { createStore, type Store } from './data/store.js'

const stores = new Set<Store>()
const directories: string[] = []
const credentials = { username: 'student', password: 'study-pass-123' }

function open(filename = ':memory:'): Store {
  const store = createStore(undefined, filename)

  stores.add(store)

  return store
}

function close(store: Store): void {
  store.close()
  stores.delete(store)
}

function cookie(response: { headers: Record<string, unknown> }): string {
  const cookies = response.headers['set-cookie'] as string[]

  return cookies[cookies.length - 1].split(';')[0]
}

afterEach(() => {
  stores.forEach((store) => store.close())
  stores.clear()
  directories.splice(0).forEach((directory) => rmSync(directory, { recursive: true, force: true }))
})

describe('Регистрация и серверные сессии', () => {
  it('разрешает чтение гостю, но запрещает запись и поддельную сессию', async () => {
    const app = createApp(open())

    expect((await request(app).get('/api/surveys')).status).toBe(200)
    expect((await request(app).get('/api/auth/me')).body.user).toBeNull()

    for (const path of ['/api/surveys', '/api/surveys/1/votes', '/api/feedback']) {
      expect((await request(app).post(path).send({})).status).toBe(401)
      expect((await request(app).post(path).set('Cookie', `feedback_session=${'a'.repeat(64)}`).send({})).status).toBe(401)
    }
  })

  it('регистрирует пользователя, хранит хеш пароля и выдаёт HttpOnly cookie', async () => {
    const store = open()
    const app = createApp(store)
    const agent = request.agent(app)
    const registered = await agent.post('/api/auth/register').send(credentials)

    expect(registered.status).toBe(201)
    expect(registered.body.user.username).toBe('student')
    expect(Object.keys(registered.body.user).sort()).toEqual(['id', 'username'])
    expect(registered.headers['set-cookie'].at(-1)).toMatch(/HttpOnly/)
    expect(registered.headers['set-cookie'].at(-1)).toMatch(/SameSite=Lax/)
    expect(store.findUser('student')?.passwordHash).not.toContain(credentials.password)
    expect(store.findUser('student')?.salt).toHaveLength(32)
    expect((await agent.get('/api/auth/me')).body).toEqual({ user: registered.body.user })
    expect((await agent.post('/api/feedback').send({ message: 'Отлично' })).status).toBe(201)
    expect((await request(app).post('/api/auth/register').send({ ...credentials, username: 'STUDENT' })).status).toBe(409)
  })

  it('проверяет ввод и неверный пароль, выход отзывает сессию на сервере', async () => {
    const app = createApp(open())
    const agent = request.agent(app)

    for (const body of [{}, { ...credentials, username: 'a' }, { ...credentials, password: '123' },
      { ...credentials, username: "x'; DROP TABLE users; --" }, { ...credentials, password: 'x'.repeat(129) }]) {
      expect((await agent.post('/api/auth/register').send(body)).status).toBe(400)
    }
    const registered = await agent.post('/api/auth/register').send(credentials)
    const previous = cookie(registered)

    expect((await agent.post('/api/auth/logout')).status).toBe(200)
    expect((await request(app).get('/api/auth/me').set('Cookie', previous)).body.user).toBeNull()
    expect((await agent.post('/api/auth/login').send({ ...credentials, password: 'wrong-password' })).status).toBe(401)
    expect((await agent.post('/api/auth/login').send({ ...credentials, username: 'missing' })).status).toBe(401)
    const loggedIn = await agent.post('/api/auth/login').send({ ...credentials, username: 'STUDENT' })

    expect(loggedIn.status).toBe(200)
    expect(cookie(loggedIn)).not.toBe(previous)
    expect((await agent.get('/api/auth/me')).body.user.username).toBe('student')
  })

  it('отклоняет истёкшие сессии и запросы с чужого сайта', async () => {
    const store = open()
    const app = createApp(store)
    const registered = await request(app).post('/api/auth/register').set('Origin', 'http://127.0.0.1:5174').send(credentials)

    expect(registered.status).toBe(201)
    expect((await request(app).post('/api/auth/login').set('Origin', 'http://localhost:5174').send(credentials)).status).toBe(200)
    expect((await request(app).post('/api/auth/login').set('Origin', 'http://127.0.0.1:5173').send(credentials)).status).toBe(403)
    const token = 'b'.repeat(64)

    store.addSession(createHash('sha256').update(token).digest('hex'), registered.body.user.id, Date.now() - 1000)
    expect((await request(app).get('/api/auth/me').set('Cookie', `feedback_session=${token}`)).body.user).toBeNull()
    expect((await request(app).post('/api/auth/login').set('Origin', 'https://other.example').send(credentials)).status).toBe(403)
  })

  it('меняет сессию при повторном входе и аннулирует предыдущую cookie', async () => {
    const app = createApp(open())
    const agent = request.agent(app)
    const registered = await agent.post('/api/auth/register').send(credentials)
    const previous = cookie(registered)

    expect((await agent.post('/api/auth/login').send(credentials)).status).toBe(200)
    expect((await request(app).get('/api/auth/me').set('Cookie', previous)).body.user).toBeNull()
    expect((await agent.get('/api/auth/me')).body.user.username).toBe('student')
  })
})

describe('Постоянное хранение SQLite', () => {
  it('сохраняет аккаунт, сессию, опрос, голос и отзыв после закрытия и повторного открытия БД', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'feedback-db-test-'))

    directories.push(directory)
    const filename = join(directory, 'test.sqlite')
    const first = open(filename)
    const agent = request.agent(createApp(first))
    const registered = await agent.post('/api/auth/register').send(credentials)
    const savedCookie = cookie(registered)
    const created = await agent.post('/api/surveys').send({ title: 'Сохраняется?', options: ['Да', 'Нет'] })

    expect(created.status).toBe(201)
    expect((await agent.post(`/api/surveys/${created.body.id}/votes`).send({ optionId: created.body.options[0].id })).status).toBe(201)
    expect((await agent.post('/api/feedback').send({ name: 'Студент', message: 'Сохранить отзыв' })).status).toBe(201)
    close(first)

    const second = open(filename)
    const app = createApp(second)

    expect((await request(app).get('/api/surveys')).body).toHaveLength(3)
    expect((await request(app).get(`/api/surveys/${created.body.id}/results`)).body.totalVotes).toBe(1)
    expect((await request(app).get('/api/auth/me').set('Cookie', savedCookie)).body.user.username).toBe('student')
    expect((await request(app).post('/api/auth/login').send(credentials)).status).toBe(200)
    const db = new DatabaseSync(filename, { readOnly: true })

    expect(db.prepare('SELECT message FROM feedback').get()?.message).toBe('Сохранить отзыв')
    const savedFeedback = await request(app).get('/api/feedback').set('Cookie', savedCookie)

    expect(savedFeedback.status).toBe(200)
    expect(savedFeedback.body).toHaveLength(1)
    expect(savedFeedback.body[0]).toMatchObject({ name: 'Студент', message: 'Сохранить отзыв' })
    db.close()
  })
})
