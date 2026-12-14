import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { createApp } from '../src/app.js'
import { createTokenService } from '../src/auth/token-service.js'
import { ApiError } from '../src/errors.js'
import {
  buildDashboard,
  calculateSaw,
  formatSawResult,
} from '../src/services/saw.service.js'

const authSecret = 'saw-test-secret-with-at-least-thirty-two-bytes'

const manualSnapshot = {
  teachers: [
    { code: 'GR-001', name: 'Guru A', status: 'Aktif' },
    { code: 'GR-002', name: 'Guru B', status: 'Nonaktif' },
  ],
  criteria: [
    { code: 'C1', name: 'Kualitas', weight: 60, type: 'Benefit' },
    { code: 'C2', name: 'Biaya', weight: 40, type: 'Cost' },
  ],
  assessments: [
    { teacherCode: 'GR-001', criterionCode: 'C1', value: 80 },
    { teacherCode: 'GR-001', criterionCode: 'C2', value: 4 },
    { teacherCode: 'GR-002', criterionCode: 'C1', value: 100 },
    { teacherCode: 'GR-002', criterionCode: 'C2', value: 5 },
  ],
}

function createSnapshotDb(snapshot) {
  let snapshotQueryCount = 0
  const db = {
    async query() {
      return [[{ 1: 1 }], []]
    },
    async execute(sql) {
      if (sql.includes('FROM admin_users')) {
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
      throw new Error('Unexpected non-transaction query in test.')
    },
    async getConnection() {
      return {
        async query() {
          return [[], []]
        },
        async execute(sql) {
          snapshotQueryCount += 1
          if (sql.includes('FROM guru')) {
            return [
              snapshot.teachers.map((teacher) => ({
                kode: teacher.code,
                nama: teacher.name,
                status: teacher.status,
              })),
              [],
            ]
          }
          if (sql.includes('FROM kriteria')) {
            return [
              snapshot.criteria.map((criterion) => ({
                kode: criterion.code,
                nama: criterion.name,
                bobot: criterion.weight,
                tipe: criterion.type,
              })),
              [],
            ]
          }
          if (sql.includes('FROM penilaian')) {
            return [
              snapshot.assessments.map((assessment) => ({
                guru_kode: assessment.teacherCode,
                kriteria_kode: assessment.criterionCode,
                nilai: assessment.value,
              })),
              [],
            ]
          }
          throw new Error('Unexpected snapshot SQL in test.')
        },
        async beginTransaction() {},
        async commit() {},
        async rollback() {},
        release() {},
      }
    },
  }
  return {
    db,
    get snapshotQueryCount() {
      return snapshotQueryCount
    },
  }
}

async function withSawServer(db, callback) {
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

test('SAW calculation matches the manual benefit-cost example', () => {
  const result = calculateSaw(manualSnapshot)
  assert.equal(result.totalWeight, 100)
  assert.deepEqual(result.criteriaWeights, [
    { criterionCode: 'C1', weight: 60, normalizedWeight: 0.6 },
    { criterionCode: 'C2', weight: 40, normalizedWeight: 0.4 },
  ])
  assert.deepEqual(result.normalizedMatrix, [
    { teacherCode: 'GR-001', values: { C1: 0.8, C2: 1 } },
    { teacherCode: 'GR-002', values: { C1: 1, C2: 0.8 } },
  ])
  assert.deepEqual(result.ranking, [
    { rank: 1, teacherCode: 'GR-002', teacherName: 'Guru B', score: 0.92 },
    { rank: 2, teacherCode: 'GR-001', teacherName: 'Guru A', score: 0.88 },
  ])
})

test('SAW formatting rounds outputs without changing source values', () => {
  const result = calculateSaw(manualSnapshot)
  const formatted = formatSawResult(result, 1)
  assert.equal(formatted.ranking[0].score, 0.9)
  assert.equal(formatted.normalizedMatrix[0].values.C1, 0.8)
  assert.equal(result.ranking[0].score, 0.92)
})

test('SAW uses teacher code as a deterministic tie breaker', () => {
  const result = calculateSaw({
    teachers: [
      { code: 'GR-002', name: 'Guru B' },
      { code: 'GR-001', name: 'Guru A' },
    ],
    criteria: [{ code: 'C1', name: 'Benefit', weight: 1, type: 'Benefit' }],
    assessments: [
      { teacherCode: 'GR-002', criterionCode: 'C1', value: 50 },
      { teacherCode: 'GR-001', criterionCode: 'C1', value: 50 },
    ],
  })
  assert.deepEqual(
    result.ranking.map((row) => row.teacherCode),
    ['GR-001', 'GR-002'],
  )
})

test('SAW rejects empty, incomplete, zero-weight, and invalid matrices', () => {
  const valid = manualSnapshot
  const cases = [
    [{ ...valid, teachers: [] }, 'SAW_NO_TEACHERS'],
    [{ ...valid, criteria: [] }, 'SAW_NO_CRITERIA'],
    [{ ...valid, assessments: valid.assessments.slice(0, 3) }, 'ASSESSMENT_INCOMPLETE'],
    [
      {
        ...valid,
        criteria: valid.criteria.map((criterion) => ({ ...criterion, weight: 0 })),
      },
      'SAW_ZERO_TOTAL_WEIGHT',
    ],
    [
      {
        ...valid,
        criteria: [{ code: 'C1', name: 'Benefit', weight: 1, type: 'Benefit' }],
        assessments: [
          { teacherCode: 'GR-001', criterionCode: 'C1', value: 0 },
          { teacherCode: 'GR-002', criterionCode: 'C1', value: 0 },
        ],
      },
      'SAW_BENEFIT_MAX_ZERO',
    ],
    [
      {
        ...valid,
        criteria: [{ code: 'C2', name: 'Cost', weight: 1, type: 'Cost' }],
        assessments: [
          { teacherCode: 'GR-001', criterionCode: 'C2', value: 0 },
          { teacherCode: 'GR-002', criterionCode: 'C2', value: 5 },
        ],
      },
      'SAW_COST_VALUE_ZERO',
    ],
  ]

  for (const [snapshot, expectedCode] of cases) {
    assert.throws(
      () => calculateSaw(snapshot),
      (error) =>
        error instanceof ApiError &&
        error.status === 422 &&
        error.code === expectedCode,
    )
  }
})

test('dashboard returns live counts and a ready ranking for complete data', () => {
  assert.deepEqual(buildDashboard(manualSnapshot), {
    teacherCount: 2,
    criterionCount: 2,
    assessmentCount: 4,
    completedAssessmentCount: 2,
    ranking: {
      ready: true,
      top: [
        { rank: 1, teacherCode: 'GR-002', teacherName: 'Guru B', score: 0.92 },
        { rank: 2, teacherCode: 'GR-001', teacherName: 'Guru A', score: 0.88 },
      ],
    },
  })
})

test('dashboard stays available when SAW is not ready', () => {
  const dashboard = buildDashboard({
    ...manualSnapshot,
    assessments: [],
  })
  assert.equal(dashboard.ranking.ready, false)
  assert.equal(dashboard.ranking.errors[0].code, 'ASSESSMENT_INCOMPLETE')
})

test('SAW endpoint returns traceable matrices and validates precision', async () => {
  const state = createSnapshotDb(manualSnapshot)
  await withSawServer(state.db, async (baseUrl, token) => {
    const headers = {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    }
    const response = await fetch(`${baseUrl}/api/v1/saw/calculate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ precision: 4 }),
    })
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.equal(body.data.decisionMatrix[0].values.C1, 80)
    assert.equal(body.data.normalizedMatrix[0].values.C1, 0.8)
    assert.equal(body.data.ranking[0].score, 0.92)

    const invalidPrecision = await fetch(`${baseUrl}/api/v1/saw/calculate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ precision: 11 }),
    })
    assert.equal(invalidPrecision.status, 400)
    assert.equal((await invalidPrecision.json()).error.code, 'VALIDATION_ERROR')
  })
})

test('results endpoint rejects incomplete assessment data', async () => {
  const incompleteSnapshot = { ...manualSnapshot, assessments: [] }
  const { db } = createSnapshotDb(incompleteSnapshot)
  await withSawServer(db, async (baseUrl, token) => {
    const response = await fetch(`${baseUrl}/api/v1/results`, {
      headers: { authorization: `Bearer ${token}` },
    })
    assert.equal(response.status, 422)
    assert.equal((await response.json()).error.code, 'ASSESSMENT_INCOMPLETE')
  })
})

test('dashboard API uses a database snapshot and calculates live rankings', async () => {
  const state = createSnapshotDb(manualSnapshot)
  await withSawServer(state.db, async (baseUrl, token) => {
    const response = await fetch(`${baseUrl}/api/v1/dashboard`, {
      headers: { authorization: `Bearer ${token}` },
    })
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.equal(body.data.teacherCount, 2)
    assert.equal(body.data.completedAssessmentCount, 2)
    assert.equal(body.data.ranking.top[0].teacherCode, 'GR-002')
    assert.equal(state.snapshotQueryCount, 3)
  })
})
