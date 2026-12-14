import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { createApp } from '../src/app.js'
import { createTokenService } from '../src/auth/token-service.js'

const authSecret = 'assessment-test-secret-with-at-least-thirty-two-bytes'
const timestamp = new Date('2026-01-01T00:00:00.000Z')

function createAssessmentDb() {
  const teachers = new Map([
    ['GR-001', { kode: 'GR-001', nama: 'Umi Khasanah', status: 'Aktif' }],
  ])
  const criteria = new Map([
    ['C1', { kode: 'C1', nama: 'Kehadiran', bobot: 10, tipe: 'Benefit' }],
    ['C2', { kode: 'C2', nama: 'Kedisiplinan', bobot: 10, tipe: 'Benefit' }],
  ])
  const assessments = new Map([
    [
      'GR-001:C1',
      { guru_kode: 'GR-001', kriteria_kode: 'C1', nilai: 90 },
    ],
  ])
  let transactionSnapshot = null
  let rollbackCount = 0
  let failOnCriterion = null

  async function execute(sql, params = []) {
    const statement = sql.replace(/\s+/g, ' ').trim()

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

    if (statement === 'SELECT kode FROM guru WHERE kode = ? LIMIT 1') {
      const teacher = teachers.get(params[0])
      return [[...(teacher ? [{ kode: teacher.kode }] : [])], []]
    }
    if (statement.startsWith('SELECT kode FROM kriteria WHERE kode = ?')) {
      const criterion = criteria.get(params[0])
      return [[...(criterion ? [{ kode: criterion.kode }] : [])], []]
    }
    if (statement.startsWith('SELECT kode FROM kriteria WHERE kode IN')) {
      return [
        params
          .filter((code) => criteria.has(code))
          .map((code) => ({ kode: code })),
        [],
      ]
    }
    if (statement.startsWith('SELECT COUNT(*) AS total FROM penilaian')) {
      return [[{ total: assessments.size }], []]
    }
    if (statement.startsWith('SELECT guru_kode, kriteria_kode, nilai FROM penilaian')) {
      let rows = [...assessments.values()]
      if (statement.includes('guru_kode = ?')) {
        rows = rows.filter((row) => row.guru_kode === params[0])
      }
      if (statement.includes('kriteria_kode = ?')) {
        const index = statement.includes('guru_kode = ?') ? 1 : 0
        rows = rows.filter((row) => row.kriteria_kode === params[index])
      }
      return [rows, []]
    }
    if (statement.startsWith('SELECT kode, nama, status FROM guru')) {
      return [[...teachers.values()], []]
    }
    if (statement.startsWith('SELECT kode, nama, bobot, tipe FROM kriteria')) {
      return [[...criteria.values()], []]
    }
    if (statement.startsWith('INSERT INTO penilaian')) {
      const [teacherCode, criterionCode, value] = params
      if (criterionCode === failOnCriterion) {
        throw Object.assign(new Error('simulated write failure'), {
          code: 'ER_CON_COUNT_ERROR',
        })
      }
      assessments.set(`${teacherCode}:${criterionCode}`, {
        guru_kode: teacherCode,
        kriteria_kode: criterionCode,
        nilai: value,
      })
      return [{ affectedRows: 1 }, []]
    }

    throw new Error(`Unexpected SQL in test: ${statement}`)
  }

  const db = {
    async query() {
      return [[{ 1: 1 }], []]
    },
    execute,
    async getConnection() {
      return {
        execute,
        async query() {
          return [[], []]
        },
        async beginTransaction() {
          transactionSnapshot = new Map(assessments)
        },
        async commit() {
          transactionSnapshot = null
        },
        async rollback() {
          assessments.clear()
          for (const [key, value] of transactionSnapshot || []) {
            assessments.set(key, value)
          }
          transactionSnapshot = null
          rollbackCount += 1
        },
        release() {},
      }
    },
  }

  return {
    db,
    assessments,
    get rollbackCount() {
      return rollbackCount
    },
    set failOnCriterion(value) {
      failOnCriterion = value
    },
  }
}

async function withAssessmentServer(db, callback) {
  const server = createApp({
    db,
    authSecret,
    accessTokenTtlSeconds: 3600,
  }).listen(0)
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

test('assessment endpoints require an authenticated admin', async () => {
  const { db } = createAssessmentDb()
  await withAssessmentServer(db, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/assessments`)
    assert.equal(response.status, 401)
  })
})

test('assessment matrix distinguishes missing values from zero', async () => {
  const { db } = createAssessmentDb()
  await withAssessmentServer(db, async (baseUrl, token) => {
    const response = await fetch(`${baseUrl}/api/v1/assessments/matrix`, {
      headers: { authorization: `Bearer ${token}` },
    })
    assert.equal(response.status, 200)
    assert.deepEqual((await response.json()).data.values, [
      {
        teacherCode: 'GR-001',
        values: { C1: 90, C2: null },
      },
    ])
  })
})

test('single assessment PUT inserts and then updates the teacher-criterion pair', async () => {
  const { db, assessments } = createAssessmentDb()
  await withAssessmentServer(db, async (baseUrl, token) => {
    const headers = {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    }
    const path = `${baseUrl}/api/v1/assessments/GR-001/C2`
    const firstResponse = await fetch(path, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ value: 85 }),
    })
    assert.equal(firstResponse.status, 200)
    assert.deepEqual((await firstResponse.json()).data, {
      teacherCode: 'GR-001',
      criterionCode: 'C2',
      value: 85,
    })

    const updateResponse = await fetch(path, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ value: 88 }),
    })
    assert.equal(updateResponse.status, 200)
    assert.equal(assessments.get('GR-001:C2').nilai, 88)
    assert.equal(assessments.size, 2)
  })
})

test('bulk assessment operation rolls back all writes on a mid-transaction failure', async () => {
  const state = createAssessmentDb()
  state.failOnCriterion = 'C2'
  await withAssessmentServer(state.db, async (baseUrl, token) => {
    const response = await fetch(`${baseUrl}/api/v1/assessments/bulk`, {
      method: 'PUT',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        teacherCode: 'GR-001',
        values: [
          { criterionCode: 'C1', value: 70 },
          { criterionCode: 'C2', value: 80 },
        ],
      }),
    })
    assert.equal(response.status, 503)
    assert.equal(state.assessments.get('GR-001:C1').nilai, 90)
    assert.equal(state.assessments.has('GR-001:C2'), false)
    assert.equal(state.rollbackCount, 1)
  })
})

test('bulk assessment rejects duplicate criteria and missing references', async () => {
  const state = createAssessmentDb()
  await withAssessmentServer(state.db, async (baseUrl, token) => {
    const headers = {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    }
    const duplicateResponse = await fetch(`${baseUrl}/api/v1/assessments/bulk`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        teacherCode: 'GR-001',
        values: [
          { criterionCode: 'C1', value: 70 },
          { criterionCode: 'C1', value: 80 },
        ],
      }),
    })
    assert.equal(duplicateResponse.status, 400)
    assert.equal((await duplicateResponse.json()).error.code, 'VALIDATION_ERROR')

    const missingResponse = await fetch(`${baseUrl}/api/v1/assessments/bulk`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        teacherCode: 'GR-001',
        values: [{ criterionCode: 'C99', value: 80 }],
      }),
    })
    assert.equal(missingResponse.status, 404)
    assert.equal((await missingResponse.json()).error.code, 'RESOURCE_NOT_FOUND')
    assert.equal(state.assessments.size, 1)
  })
})

test('assessment input rejects negative and over-precision values', async () => {
  const { db, assessments } = createAssessmentDb()
  await withAssessmentServer(db, async (baseUrl, token) => {
    const headers = {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    }
    for (const value of [-1, 1.234]) {
      const response = await fetch(
        `${baseUrl}/api/v1/assessments/GR-001/C1`,
        {
          method: 'PUT',
          headers,
          body: JSON.stringify({ value }),
        },
      )
      assert.equal(response.status, 400)
      assert.equal((await response.json()).error.code, 'VALIDATION_ERROR')
    }
    assert.equal(assessments.get('GR-001:C1').nilai, 90)
  })
})

test('assessment listing applies supported filters and pagination', async () => {
  const { db } = createAssessmentDb()
  await withAssessmentServer(db, async (baseUrl, token) => {
    const response = await fetch(
      `${baseUrl}/api/v1/assessments?teacherCode=GR-001&criterionCode=C1&page=1&limit=5`,
      { headers: { authorization: `Bearer ${token}` } },
    )
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.deepEqual(body.data, [
      { teacherCode: 'GR-001', criterionCode: 'C1', value: 90 },
    ])
    assert.deepEqual(body.meta.pagination, {
      page: 1,
      limit: 5,
      totalItems: 1,
      totalPages: 1,
    })
  })
})

test('single assessment PUT returns 404 for missing teachers', async () => {
  const { db } = createAssessmentDb()
  await withAssessmentServer(db, async (baseUrl, token) => {
    const response = await fetch(
      `${baseUrl}/api/v1/assessments/GR-999/C1`,
      {
        method: 'PUT',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ value: 80 }),
      },
    )
    assert.equal(response.status, 404)
    assert.equal((await response.json()).error.code, 'RESOURCE_NOT_FOUND')
  })
})
