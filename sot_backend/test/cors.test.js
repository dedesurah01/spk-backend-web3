import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { createApp } from '../src/app.js'
import { loadConfig } from '../src/config.js'

const authSecret = 'test-secret-that-is-at-least-thirty-two-bytes'
const allowedOrigin = 'https://frontend.example.test'

async function withServer(corsOrigins, callback) {
  const server = createApp({
    db: {
      async query() {
        return [[], []]
      },
      async execute() {
        return [[], []]
      },
    },
    authSecret,
    accessTokenTtlSeconds: 3600,
    corsOrigins,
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

test('CORS allows configured origins and required preflight headers', async () => {
  await withServer([allowedOrigin], async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/health`, {
      method: 'OPTIONS',
      headers: {
        Origin: allowedOrigin,
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    })

    assert.equal(response.status, 204)
    assert.equal(response.headers.get('access-control-allow-origin'), allowedOrigin)
    assert.match(
      response.headers.get('access-control-allow-headers'),
      /Authorization/i,
    )
    assert.match(response.headers.get('access-control-allow-methods'), /GET/)
  })
})

test('CORS omits allow headers for origins outside the configured allowlist', async () => {
  await withServer([allowedOrigin], async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { Origin: 'https://untrusted.example.test' },
    })

    assert.equal(response.status, 200)
    assert.equal(response.headers.get('access-control-allow-origin'), null)
  })
})

test('configuration parses unique origins and rejects non-origin URLs', () => {
  const config = loadConfig({
    DB_HOST: 'localhost',
    DB_USER: 'spk',
    DB_NAME: 'spk',
    AUTH_JWT_SECRET: authSecret,
    CORS_ORIGINS: ' https://frontend.example.test,https://frontend.example.test ',
  })
  assert.deepEqual(config.corsOrigins, [allowedOrigin])

  assert.throws(
    () =>
      loadConfig({
        DB_HOST: 'localhost',
        DB_USER: 'spk',
        DB_NAME: 'spk',
        AUTH_JWT_SECRET: authSecret,
        CORS_ORIGINS: 'https://frontend.example.test/app',
      }),
    /CORS_ORIGINS contains an invalid origin/,
  )
})
