import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { loadConfig } from '../src/config.js'
import { createPool } from '../src/database.js'

const BCRYPT_COST = 12

function readAdminInput(env) {
  const name = env.ADMIN_NAME?.trim()
  const email = env.ADMIN_EMAIL?.trim().toLowerCase()
  const password = env.ADMIN_PASSWORD

  if (
    !name ||
    name.length > 100 ||
    !email ||
    email.length > 150 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof password !== 'string' ||
    Buffer.byteLength(password, 'utf8') < 12 ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new Error(
      'Set valid ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD (12–72 UTF-8 bytes).',
    )
  }

  return { name, email, password }
}

async function createAdmin() {
  const { name, email, password } = readAdminInput(process.env)
  const config = loadConfig()
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST)
  delete process.env.ADMIN_PASSWORD

  const pool = createPool(config.database)
  try {
    await pool.execute(
      `INSERT INTO admin_users (name, email, password_hash)
       VALUES (?, ?, ?)`,
      [name, email, passwordHash],
    )
    console.log('Admin account provisioned.')
  } finally {
    await pool.end()
  }
}

createAdmin().catch((error) => {
  delete process.env.ADMIN_PASSWORD
  console.error(`Admin provisioning failed (${error.code || 'INVALID_INPUT'}).`)
  process.exitCode = 1
})
