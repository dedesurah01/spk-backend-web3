import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { createApp } from '../src/app.js'
import { loadConfig } from '../src/config.js'

const testAuthSecret = 'test-secret-that-is-at-least-thirty-two-bytes'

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

test('health reports application and database readiness', async () => {
  let queried = false
  await withServer(
    {
      async query(sql) {
        queried = sql === 'SELECT 1'
      },
      async execute() {
        return [[], []]
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/v1/health`)
      assert.equal(response.status, 200)
      assert.deepEqual(await response.json(), {
        data: { status: 'ok', database: 'ok' },
      })
    },
  )
  assert.equal(queried, true)
})

test('health returns a safe unavailable response when the database fails', async () => {
  await withServer(
    {
      async query() {
        throw new Error('private database connection detail')
      },
      async execute() {
        return [[], []]
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/v1/health`)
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

test('unknown routes use the documented error response', async () => {
  await withServer(
    {
      async query() {},
      async execute() {
        return [[], []]
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/v1/unknown`)
      assert.equal(response.status, 404)
      assert.deepEqual(await response.json(), {
        error: {
          code: 'RESOURCE_NOT_FOUND',
          message: 'Endpoint tidak ditemukan.',
        },
      })
    },
  )
})

test('malformed JSON uses the documented client error response', async () => {
  await withServer(
    {
      async query() {},
      async execute() {
        return [[], []]
      },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/v1/health`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{',
      })
      assert.equal(response.status, 400)
      assert.deepEqual(await response.json(), {
        error: {
          code: 'INVALID_JSON',
          message: 'Body JSON tidak valid.',
        },
      })
    },
  )
})

test('configuration requires database identity and valid ports', () => {
  assert.throws(
    () => loadConfig({}),
    /Missing required environment variable: DB_HOST/,
  )
  assert.throws(
    () =>
      loadConfig({
        APP_PORT: 'not-a-port',
        DB_HOST: 'localhost',
        DB_USER: 'spk',
        DB_NAME: 'spk',
      }),
    /APP_PORT must be a positive integer/,
  )
  assert.throws(
    () =>
      loadConfig({
        APP_PORT: '65536',
        DB_HOST: 'localhost',
        DB_USER: 'spk',
        DB_NAME: 'spk',
      }),
    /APP_PORT must not exceed 65535/,
  )
  assert.throws(
    () =>
      loadConfig({
        DB_HOST: 'localhost',
        DB_USER: 'spk',
        DB_NAME: 'spk',
        AUTH_JWT_SECRET: 'too-short',
      }),
    /AUTH_JWT_SECRET must be at least 32 bytes/,
  )
})
