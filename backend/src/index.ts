import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createApp } from './app.js'
import { createStore } from './data/store.js'

const port = Number(process.env.PORT ?? 3001)
const databasePath = process.env.DATABASE_PATH
  ? resolve(process.env.DATABASE_PATH)
  : fileURLToPath(new URL('../data/feedback.sqlite', import.meta.url))

mkdirSync(dirname(databasePath), { recursive: true })
const store = createStore(undefined, databasePath)
const server = createApp(store).listen(port, () => {
  console.info(`API работает: http://localhost:${port}`)
  console.info(`SQLite: ${databasePath}`)
})

function shutdown(): void {
  server.close(() => {
    store.close()
    process.exit(0)
  })
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
