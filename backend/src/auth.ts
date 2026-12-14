import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

import type { Store } from './data/store.js'
import type { User } from './types.js'
import type { Request, Response } from 'express'

const deriveKey = promisify(scrypt)
const cookieName = 'feedback_session'
const sessionAge = 7 * 24 * 60 * 60 * 1000
const cookieOptions = {
  httpOnly: true, sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production', path: '/'
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  return (await deriveKey(password, salt, 64) as Buffer).toString('hex')
}

export async function checkPassword(password: string, salt: string, expected: string): Promise<boolean> {
  const actual = Buffer.from(await hashPassword(password, salt), 'hex')
  const saved = Buffer.from(expected, 'hex')

  return actual.length === saved.length && timingSafeEqual(actual, saved)
}

function sessionId(request: Request): string | undefined {
  const value = request.headers.cookie?.split(';')
    .map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1)

  return value && /^[a-f0-9]{64}$/.test(value)
    ? createHash('sha256').update(value).digest('hex')
    : undefined
}

export function currentUser(store: Store, request: Request): User | undefined {
  const id = sessionId(request)

  return id ? store.session(id) : undefined
}

export function endSession(store: Store, request: Request, response: Response): void {
  const id = sessionId(request)

  if (id) store.removeSession(id)
  response.clearCookie(cookieName, cookieOptions)
}

export function startSession(store: Store, user: User, request: Request, response: Response): void {
  endSession(store, request, response)
  const token = randomBytes(32).toString('hex')

  store.addSession(createHash('sha256').update(token).digest('hex'), user.id, Date.now() + sessionAge)
  response.cookie(cookieName, token, { ...cookieOptions, maxAge: sessionAge })
}
