import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { createApp } from '../src/app.js'
import { createTokenService } from '../src/auth/token-service.js'

const authSecret = 'master-data-test-secret-with-at-least-32-bytes'
const timestamp = new Date('2026-01-01T00:00:00.000Z')

function createMemoryDb() {
  const teachers = new Map([
    [
      'GR-001',
      {
        kode: 'GR-001',
        nama: 'Umi Khasanah',
        email: 'umi@example.test',
        status: 'Aktif',
        created_at: timestamp,
        updated_at: timestamp,
      },
    ],
  ])
  const criteria = new Map([
    [
      'C1',
      {
        kode: 'C1',
        nama: 'Kehadiran',
        bobot: 10,
        tipe: 'Benefit',
        created_at: timestamp,
        updated_at: timestamp,
      },
    ],
  ])
  const calls = []

  const db = {
    async query() {
      return [[{ 1: 1 }], []]
    },

    async execute(sql, params = []) {
      const statement = sql.replace(/\s+/g, ' ').trim()
      calls.push({ statement, params })

      if (statement.includes('FROM admin_users')) {
        return [
          [
            {
              id: 1,
              name: 'Administrator',
              email: 'admin@example.test',
              status: 'Aktif',
            },
          ],
          [],
        ]
      }

      if (statement.startsWith('SELECT COUNT(*) AS total FROM guru')) {
        return [[{ total: teachers.size }], []]
      }
      if (statement.startsWith('SELECT COUNT(*) AS total FROM kriteria')) {
        return [[{ total: criteria.size }], []]
      }

      if (statement.startsWith('SELECT kode, nama, email, status, created_at, updated_at FROM guru WHERE kode = ?')) {
        const row = teachers.get(params[0])
        return [[...(row ? [row] : [])], []]
      }
      if (statement.startsWith('SELECT kode, nama, email, status, created_at, updated_at FROM guru')) {
        return [[...teachers.values()], []]
      }
      if (statement.startsWith('SELECT kode, nama, bobot, tipe, created_at, updated_at FROM kriteria WHERE kode = ?')) {
        const row = criteria.get(params[0])
        return [[...(row ? [row] : [])], []]
      }
      if (statement.startsWith('SELECT kode, nama, bobot, tipe, created_at, updated_at FROM kriteria')) {
        return [[...criteria.values()], []]
      }

      if (statement.startsWith('INSERT INTO guru')) {
        const [code, name, email, status] = params
        if (teachers.has(code)) {
          throw Object.assign(new Error('duplicate key'), { code: 'ER_DUP_ENTRY' })
        }
        teachers.set(code, {
          kode: code,
          nama: name,
          email,
          status,
          created_at: timestamp,
          updated_at: timestamp,
        })
        return [{ affectedRows: 1 }, []]
      }
      if (statement.startsWith('UPDATE guru')) {
        const code = params[params.length - 1]
        const row = teachers.get(code)
        if (!row) return [{ affectedRows: 0 }, []]
        const assignments = statement.match(/SET (.*), updated_at =/)[1]
        assignments.split(', ').forEach((assignment, index) => {
          const field = assignment.split(' = ')[0]
          const columnMap = { nama: 'nama', email: 'email', status: 'status' }
          row[columnMap[field]] = params[index]
        })
        row.updated_at = new Date()
        return [{ affectedRows: 1 }, []]
      }
      if (statement.startsWith('DELETE FROM guru')) {
        return [{ affectedRows: Number(teachers.delete(params[0])) }, []]
      }

      if (statement.startsWith('INSERT INTO kriteria')) {
        const [code, name, weight, type] = params
        if (criteria.has(code)) {
          throw Object.assign(new Error('duplicate key'), { code: 'ER_DUP_ENTRY' })
        }
        criteria.set(code, {
          kode: code,
          nama: name,
          bobot: weight,
          tipe: type,
          created_at: timestamp,
          updated_at: timestamp,
        })
        return [{ affectedRows: 1 }, []]
      }
      if (statement.startsWith('UPDATE kriteria')) {
        const code = params[params.length - 1]
        const row = criteria.get(code)
        if (!row) return [{ affectedRows: 0 }, []]
        const assignments = statement.match(/SET (.*), updated_at =/)[1]
        assignments.split(', ').forEach((assignment, index) => {
          const field = assignment.split(' = ')[0]
          const columnMap = { nama: 'nama', bobot: 'bobot', tipe: 'tipe' }
          row[columnMap[field]] = params[index]
        })
        row.updated_at = new Date()
        return [{ affectedRows: 1 }, []]
      }
      if (statement.startsWith('DELETE FROM kriteria')) {
        return [{ affectedRows: Number(criteria.delete(params[0])) }, []]
      }

      throw new Error(`Unexpected SQL in test: ${statement}`)
    },
  }

  return { db, calls, teachers, criteria }
}

async function withMasterDataServer(db, callback) {
  const app = createApp({
    db,
    authSecret,
    accessTokenTtlSeconds: 3600,
  })
  const server = app.listen(0)
  await once(server, 'listening')

  try {
    const address = server.address()
    const token = await createTokenService(authSecret, 3600).sign(1)
    await callback(`http://127.0.0.1:${address.port}`, token)
  } finally {
    server.close()
    await once(server, 'close')
  }
}

test('master data endpoints require an authenticated admin', async () => {
  const { db } = createMemoryDb()
  await withMasterDataServer(db, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/teachers`)
    assert.equal(response.status, 401)
    assert.equal((await response.json()).error.code, 'AUTH_INVALID_TOKEN')
  })
})

test('teacher list validates filters and returns pagination metadata', async () => {
  const { db, calls } = createMemoryDb()
  await withMasterDataServer(db, async (baseUrl, token) => {
    const response = await fetch(
      `${baseUrl}/api/v1/teachers?q=Umi&status=Aktif&page=1&limit=5&sort=name&order=desc`,
      { headers: { authorization: `Bearer ${token}` } },
    )
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.equal(body.data[0].code, 'GR-001')
    assert.deepEqual(body.meta.pagination, {
      page: 1,
      limit: 5,
      totalItems: 1,
      totalPages: 1,
    })
    const listQuery = calls.find((call) =>
      call.statement.startsWith('SELECT kode, nama, email, status, created_at, updated_at FROM guru ') &&
      call.statement.includes('LIMIT ? OFFSET ?'),
    )
    assert.match(listQuery.statement, /ORDER BY nama desc/)
    assert.deepEqual(listQuery.params, [
      '%Umi%',
      '%Umi%',
      '%Umi%',
      'Aktif',
      5,
      0,
    ])
  })
})

test('teacher create, update, and delete use validated resource data', async () => {
  const { db, teachers } = createMemoryDb()
  await withMasterDataServer(db, async (baseUrl, token) => {
    const headers = {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    }
    const createResponse = await fetch(`${baseUrl}/api/v1/teachers`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        code: 'GR-002',
        name: '  Siti Nurhaliza ',
        email: '',
      }),
    })
    assert.equal(createResponse.status, 201)
    assert.deepEqual((await createResponse.json()).data, {
      code: 'GR-002',
      name: 'Siti Nurhaliza',
      email: null,
      status: 'Aktif',
      createdAt: timestamp.toISOString(),
      updatedAt: timestamp.toISOString(),
    })

    const updateResponse = await fetch(`${baseUrl}/api/v1/teachers/GR-002`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status: 'Nonaktif' }),
    })
    assert.equal(updateResponse.status, 200)
    assert.equal((await updateResponse.json()).data.status, 'Nonaktif')

    const deleteResponse = await fetch(`${baseUrl}/api/v1/teachers/GR-002`, {
      method: 'DELETE',
      headers,
    })
    assert.equal(deleteResponse.status, 204)
    assert.equal(teachers.has('GR-002'), false)
  })
})

test('duplicate teacher codes return 409 and invalid teacher bodies return 400', async () => {
  const { db } = createMemoryDb()
  await withMasterDataServer(db, async (baseUrl, token) => {
    const headers = {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    }
    const duplicateResponse = await fetch(`${baseUrl}/api/v1/teachers`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ code: 'GR-001', name: 'Duplicate' }),
    })
    assert.equal(duplicateResponse.status, 409)
    assert.equal(
      (await duplicateResponse.json()).error.code,
      'DUPLICATE_RESOURCE',
    )

    const invalidResponse = await fetch(`${baseUrl}/api/v1/teachers`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ code: 'GR-009', name: 'New', unknown: true }),
    })
    assert.equal(invalidResponse.status, 400)
    assert.equal((await invalidResponse.json()).error.code, 'VALIDATION_ERROR')

    const nullStatusResponse = await fetch(`${baseUrl}/api/v1/teachers`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ code: 'GR-009', name: 'New', status: null }),
    })
    assert.equal(nullStatusResponse.status, 400)
  })
})

test('criteria endpoints validate SQL sort keys and criterion weights', async () => {
  const { db, calls } = createMemoryDb()
  await withMasterDataServer(db, async (baseUrl, token) => {
    const headers = {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    }
    const createResponse = await fetch(`${baseUrl}/api/v1/criteria`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        code: 'C2',
        name: '  Komunikasi ',
        weight: 5.25,
      }),
    })
    assert.equal(createResponse.status, 201)
    assert.deepEqual((await createResponse.json()).data, {
      code: 'C2',
      name: 'Komunikasi',
      weight: 5.25,
      type: 'Benefit',
      createdAt: timestamp.toISOString(),
      updatedAt: timestamp.toISOString(),
    })

    const masterDataCallCount = () =>
      calls.filter((call) => !call.statement.includes('FROM admin_users')).length
    const beforeInvalidSort = masterDataCallCount()
    const invalidSortResponse = await fetch(
      `${baseUrl}/api/v1/criteria?sort=code%20DESC`,
      { headers: { authorization: `Bearer ${token}` } },
    )
    assert.equal(invalidSortResponse.status, 400)
    assert.equal(masterDataCallCount(), beforeInvalidSort)

    const invalidOrderResponse = await fetch(
      `${baseUrl}/api/v1/criteria?order=asc&order=desc`,
      { headers: { authorization: `Bearer ${token}` } },
    )
    assert.equal(invalidOrderResponse.status, 400)

    const invalidWeightResponse = await fetch(`${baseUrl}/api/v1/criteria`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        code: 'C3',
        name: 'Nilai pecahan',
        weight: 1.234,
      }),
    })
    assert.equal(invalidWeightResponse.status, 400)
    assert.equal((await invalidWeightResponse.json()).error.code, 'VALIDATION_ERROR')

    const nullTypeResponse = await fetch(`${baseUrl}/api/v1/criteria`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        code: 'C3',
        name: 'Tipe invalid',
        weight: 1,
        type: null,
      }),
    })
    assert.equal(nullTypeResponse.status, 400)
  })
})
