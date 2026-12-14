import 'dotenv/config'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadConfig } from '../src/config.js'
import { createPool } from '../src/database.js'

const currentDirectory = path.dirname(fileURLToPath(import.meta.url))
const migrationsDirectory = path.join(currentDirectory, '..', 'migrations')

function splitStatements(sql) {
  return sql
    .split(';')
    .map((statement) => statement.trim())
    .filter(Boolean)
}

async function runMigrations() {
  const config = loadConfig()
  const pool = createPool(config.database)
  let connection

  try {
    connection = await pool.getConnection()
    await connection.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        migration_name VARCHAR(255) PRIMARY KEY,
        applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
      )
    `)

    const files = (await readdir(migrationsDirectory))
      .filter((name) => /^\d+_[\w-]+\.sql$/.test(name))
      .sort()

    for (const migrationName of files) {
      const [applied] = await connection.execute(
        'SELECT migration_name FROM schema_migrations WHERE migration_name = ?',
        [migrationName],
      )
      if (applied.length > 0) continue

      const sql = await readFile(
        path.join(migrationsDirectory, migrationName),
        'utf8',
      )
      for (const statement of splitStatements(sql)) {
        await connection.query(statement)
      }
      await connection.execute(
        'INSERT INTO schema_migrations (migration_name) VALUES (?)',
        [migrationName],
      )
      console.log(`Applied migration ${migrationName}.`)
    }
  } finally {
    if (connection) connection.release()
    await pool.end()
  }
}

runMigrations().catch((error) => {
  console.error(`Migration failed (${error.code || 'UNKNOWN'}).`)
  process.exitCode = 1
})
