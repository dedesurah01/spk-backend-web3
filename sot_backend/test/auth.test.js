import assert from 'node:assert/strict'
import { once } from 'node:events'
import bcrypt from 'bcryptjs'
import { SignJWT } from 'jose'
import test from 'node:test'
import { createApp } from '../src/app.js'

const testAuthSecret = 'test-secret-that-is-at-least-thirty-two-bytes'
const tokenKey = new TextEncoder().encode(testAuthSecret)

async function withServer(db, callback) {
  const server = createApp({
    db,
    authSecret: testAuthSecret,
    accessTokenTtlSeconds: 3600,
  }).listen(0)
  await once(server, 'listening')

  try {
    const address = server.address()
    await callback(`http://127.0.0.1:${address.port}`)
  } finally {
    server.close()
    await once(server, 'close')
  }
}

function createAdminDatabase(admin) {
  return {
    async query() {
      return [[{ 1: 1 }], []]
    },
    async execute(sql, params) {
      if (sql.includes('WHERE email = ?')) {
        return [[admin && admin.email === params[0] ? admin : null].filter(Boolean), []]
      }
      if (sql.includes('WHERE id = ?')) {
        return [[admin && String(admin.id) === params[0] && admin.status === 'Aktif'
          ? {
              id: admin.id,
              name: admin.name,
              email: admin.email,
              status: admin.status,
            }
          : null].filter(Boolean), []]
      }
      throw new Error('Unexpected SQL query in test.')
    },
  }
}

async function login(baseUrl, password = 'correct-password') {
  return fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'admin@example.test', password }),
  })
}

test('admin can log in, access profile, and log out', async () => {
  const admin = {
    id: 7,
    name: 'Administrator',
    email: 'admin@example.test',
    password_hash: await bcrypt.hash('correct-password', 4),
    status: 'Aktif',
  }
  await withServer(createAdminDatabase(admin), async (baseUrl) => {
    const loginResponse = await login(baseUrl)
    assert.equal(loginResponse.status, 200)
    const loginBody = await loginResponse.json()
    assert.equal(loginBody.data.expiresIn, 3600)
    assert.equal(loginBody.data.user.id, 7)
    assert.equal('password_hash' in loginBody.data.user, false)

    const headers = { authorization: `Bearer ${loginBody.data.accessToken}` }
    const profileResponse = await fetch(`${baseUrl}/api/v1/auth/me`, { headers })
    assert.equal(profileResponse.status, 200)
    assert.deepEqual(await profileResponse.json(), {
      data: { id: 7, name: 'Administrator', email: 'admin@example.test' },
    })

    const logoutResponse = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers,
    })
    assert.equal(logoutResponse.status, 204)
  })
})

test('login rejects invalid credentials with a generic response', async () => {
  const admin = {
    id: 7,
    name: 'Administrator',
    email: 'admin@example.test',
    password_hash: await bcrypt.hash('correct-password', 4),
    status: 'Aktif',
  }
  await withServer(createAdminDatabase(admin), async (baseUrl) => {
    const response = await login(baseUrl, 'wrong-password')
    assert.equal(response.status, 401)
    assert.deepEqual(await response.json(), {
      error: {
        code: 'AUTH_INVALID_CREDENTIALS',
        message: 'Email atau password salah.',
      },
    })
  })
})

test('login hides database errors behind a service-unavailable response', async () => {
  await withServer(
    {
      async query() {
        return [[{ 1: 1 }], []]
      },
      async execute() {
        throw new Error('private database connection detail')
      },
    },
    async (baseUrl) => {
      const response = await login(baseUrl)
      assert.equal(response.status, 503)
      assert.deepEqual(await response.json(), {
        error: {
          code: 'DATABASE_UNAVAILABLE',
          message: 'Layanan database tidak tersedia.',
        },
      })
    },
  )
})

test('protected auth routes reject missing, expired, and invalid tokens', async () => {
  await withServer(createAdminDatabase(null), async (baseUrl) => {
    const missingResponse = await fetch(`${baseUrl}/api/v1/auth/me`)
    assert.equal(missingResponse.status, 401)

    const expiredToken = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject('7')
      .setIssuer('spk-nurul-fikri-backend')
      .setAudience('spk-nurul-fikri-client')
      .setIssuedAt(Math.floor(Date.now() / 1000) - 120)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(tokenKey)
    const expiredResponse = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { authorization: `Bearer ${expiredToken}` },
    })
    assert.equal(expiredResponse.status, 401)
    assert.equal((await expiredResponse.json()).error.code, 'AUTH_TOKEN_EXPIRED')

    const invalidResponse = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { authorization: 'Bearer invalid-token' },
    })
    assert.equal(invalidResponse.status, 401)
    assert.equal((await invalidResponse.json()).error.code, 'AUTH_INVALID_TOKEN')
  })
})

test('non-active admins cannot use an issued token', async () => {
  const admin = {
    id: 7,
    name: 'Administrator',
    email: 'admin@example.test',
    password_hash: await bcrypt.hash('correct-password', 4),
    status: 'Aktif',
  }
  const db = createAdminDatabase(admin)
  await withServer(db, async (baseUrl) => {
    const loginResponse = await login(baseUrl)
    const { data } = await loginResponse.json()
    admin.status = 'Nonaktif'

    const response = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { authorization: `Bearer ${data.accessToken}` },
    })
    assert.equal(response.status, 401)
    assert.equal((await response.json()).error.code, 'AUTH_INVALID_TOKEN')
  })
})

test('login endpoint rate-limits repeated invalid requests', async () => {
  await withServer(createAdminDatabase(null), async (baseUrl) => {
    let lastResponse
    for (let attempt = 0; attempt < 11; attempt += 1) {
      lastResponse = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      })
    }
    assert.equal(lastResponse.status, 429)
    assert.equal(
      (await lastResponse.json()).error.code,
      'RATE_LIMIT_EXCEEDED',
    )
  })
})
