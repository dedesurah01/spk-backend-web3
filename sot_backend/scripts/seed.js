import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadConfig } from '../src/config.js'
import { createPool } from '../src/database.js'

const currentDirectory = path.dirname(fileURLToPath(import.meta.url))
const seedFile = path.join(currentDirectory, '..', 'dummy_data.sql')

async function runSeed() {
  const config = loadConfig()
  const pool = createPool(config.database)
  let connection
  let transactionStarted = false

  try {
    const sql = await readFile(seedFile, 'utf8')
    const statements = sql
      .replace(/^\s*--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean)

    connection = await pool.getConnection()
    for (const statement of statements) {
      if (/^INSERT\s+INTO\b/i.test(statement)) {
        if (!transactionStarted) {
          await connection.beginTransaction()
          transactionStarted = true
        }
      } else if (!/^CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\b/i.test(statement)) {
        throw new Error('Seed file contains an unsupported SQL statement.')
      }

      await connection.query(statement)
    }

    if (transactionStarted) await connection.commit()
    console.log('Seed completed. It inserts example teachers and criteria only.')
  } catch (error) {
    if (transactionStarted && connection) {
      await connection.rollback()
    }
    throw error
  } finally {
    if (connection) connection.release()
    await pool.end()
  }
}

runSeed().catch((error) => {
  console.error(`Seed failed (${error.code || 'UNKNOWN'}).`)
  process.exitCode = 1
})
