import 'dotenv/config'
import { createApp } from './app.js'
import { loadConfig } from './config.js'
import { createPool } from './database.js'

const config = loadConfig()
const pool = createPool(config.database)
const app = createApp({
  db: pool,
  authSecret: config.auth.jwtSecret,
  accessTokenTtlSeconds: config.auth.accessTokenTtlSeconds,
  corsOrigins: config.corsOrigins,
})
const server = app.listen(config.port, () => {
  console.log(`SPK backend listening on port ${config.port}.`)
})

let shuttingDown = false

async function shutdown() {
  if (shuttingDown) return
  shuttingDown = true

  server.close(async () => {
    try {
      await pool.end()
      process.exitCode = 0
    } catch {
      console.error('Failed to close the database pool cleanly.')
      process.exitCode = 1
    }
  })
}

server.on('error', () => {
  console.error('Failed to start the SPK backend server.')
  process.exitCode = 1
  void pool.end().catch(() => {
    console.error('Failed to close the database pool cleanly.')
  })
})

process.on('SIGINT', () => void shutdown())
process.on('SIGTERM', () => void shutdown())
