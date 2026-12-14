import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

import { seeds } from './seeds.js'

import type { Choice, Feedback, Survey, SurveyResults, SurveySummary, User } from '../types.js'

type Credentials = User & { salt: string, passwordHash: string }

export function percent(votes: number, total: number): number {
  return total === 0 ? 0 : Math.round(votes / total * 100)
}

// Tests use a separate in-memory SQLite database. The server supplies a file path.
export function createStore(initial: Survey[] = seeds, filename = ':memory:') {
  const db = new DatabaseSync(filename)

  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS surveys (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS choices (
      id TEXT PRIMARY KEY,
      survey_id TEXT NOT NULL REFERENCES surveys(id) ON DELETE CASCADE,
      text TEXT NOT NULL, votes INTEGER NOT NULL DEFAULT 0 CHECK(votes >= 0),
      position INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS choices_survey ON choices(survey_id);
    CREATE TABLE IF NOT EXISTS feedback (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, message TEXT NOT NULL, createdAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      salt TEXT NOT NULL, passwordHash TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
  `)

  function insertSurvey(survey: Survey): void {
    db.prepare('INSERT INTO surveys (id, title, description) VALUES (?, ?, ?)')
      .run(survey.id, survey.title, survey.description)
    const insertChoice = db.prepare('INSERT INTO choices (id, survey_id, text, votes, position) VALUES (?, ?, ?, ?, ?)')

    survey.options.forEach((choice, position) => {
      insertChoice.run(choice.id, survey.id, choice.text, choice.votes, position)
    })
  }

  function transaction<T>(action: () => T): T {
    db.exec('BEGIN IMMEDIATE')

    try {
      const value = action()

      db.exec('COMMIT')

      return value
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  transaction(() => {
    const version = db.prepare('PRAGMA user_version').get() as { user_version: number }

    if (version.user_version === 0) {
      initial.forEach(insertSurvey)
      db.exec('PRAGMA user_version = 1')
    }
  })

  function getSurvey(id: string): Survey | undefined {
    const survey = db.prepare('SELECT id, title, description FROM surveys WHERE id = ?').get(id) as
      Omit<Survey, 'options'> | undefined

    if (!survey) return undefined
    const options = db.prepare('SELECT id, text, votes FROM choices WHERE survey_id = ? ORDER BY position').all(id) as Choice[]

    return { ...survey, options }
  }

  function summary(survey: Survey): SurveySummary {
    return {
      id: survey.id, title: survey.title, description: survey.description,
      totalVotes: survey.options.reduce((total, option) => total + option.votes, 0)
    }
  }

  return {
    close(): void { db.close() },
    list(): SurveySummary[] {
      return db.prepare(`SELECT s.id, s.title, s.description, COALESCE(SUM(c.votes), 0) AS totalVotes
        FROM surveys s LEFT JOIN choices c ON c.survey_id = s.id
        GROUP BY s.id ORDER BY s.rowid`).all() as SurveySummary[]
    },
    get: getSurvey,
    results(id: string): SurveyResults | undefined {
      const survey = getSurvey(id)

      if (!survey) return undefined
      const info = summary(survey)

      return { ...info, options: survey.options.map((option) => ({
        ...option, percent: percent(option.votes, info.totalVotes)
      })) }
    },
    addSurvey(title: string, description: string, options: string[]): Survey {
      const survey: Survey = {
        id: randomUUID(), title, description,
        options: options.map((text) => ({ id: randomUUID(), text: text.trim(), votes: 0 }))
      }

      transaction(() => insertSurvey(survey))

      return survey
    },
    vote(surveyId: string, optionId: string): boolean {
      return db.prepare('UPDATE choices SET votes = votes + 1 WHERE id = ? AND survey_id = ?')
        .run(optionId, surveyId).changes === 1
    },
    listFeedback(): Feedback[] {
      return db.prepare('SELECT id, name, message, createdAt FROM feedback ORDER BY createdAt DESC, rowid DESC')
        .all() as Feedback[]
    },
    addFeedback(name: string, message: string): Feedback {
      const entry: Feedback = { id: randomUUID(), name, message, createdAt: new Date().toISOString() }

      db.prepare('INSERT INTO feedback (id, name, message, createdAt) VALUES (?, ?, ?, ?)')
        .run(entry.id, entry.name, entry.message, entry.createdAt)

      return entry
    },
    findUser(username: string): Credentials | undefined {
      return db.prepare('SELECT id, username, salt, passwordHash FROM users WHERE username = ?')
        .get(username) as Credentials | undefined
    },
    addUser(username: string, salt: string, passwordHash: string): User | undefined {
      if (db.prepare('SELECT id FROM users WHERE username = ?').get(username)) return undefined
      const user: User = { id: randomUUID(), username }

      db.prepare('INSERT INTO users (id, username, salt, passwordHash) VALUES (?, ?, ?, ?)')
        .run(user.id, user.username, salt, passwordHash)

      return user
    },
    addSession(id: string, userId: string, expiresAt: number): void {
      db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now())
      db.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)').run(id, userId, expiresAt)
    },
    session(id: string): User | undefined {
      return db.prepare(`SELECT users.id, users.username FROM sessions
        JOIN users ON users.id = sessions.user_id WHERE sessions.id = ? AND expires_at > ?`)
        .get(id, Date.now()) as User | undefined
    },
    removeSession(id: string): void {
      db.prepare('DELETE FROM sessions WHERE id = ?').run(id)
    }
  }
}

export type Store = ReturnType<typeof createStore>
