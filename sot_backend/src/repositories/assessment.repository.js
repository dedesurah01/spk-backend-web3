import { ApiError } from '../errors.js'
import { parseListOptions } from '../http/pagination.js'
import { withTransaction } from '../database/transaction.js'

const ASSESSMENT_SORT_COLUMNS = { code: 'guru_kode' }
const MAX_VALUE = 99999999.99

function mapAssessment(row) {
  return {
    teacherCode: row.guru_kode,
    criterionCode: row.kriteria_kode,
    value: Number(row.nilai),
  }
}

async function requireTeacher(connection, teacherCode) {
  const [rows] = await connection.execute(
    'SELECT kode FROM guru WHERE kode = ? LIMIT 1',
    [teacherCode],
  )
  if (rows.length === 0) {
    throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Guru tidak ditemukan.')
  }
}

async function requireCriterion(connection, criterionCode) {
  const [rows] = await connection.execute(
    'SELECT kode FROM kriteria WHERE kode = ? LIMIT 1',
    [criterionCode],
  )
  if (rows.length === 0) {
    throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Kriteria tidak ditemukan.')
  }
}

async function upsertValue(connection, teacherCode, criterionCode, value) {
  await connection.execute(
    `INSERT INTO penilaian (guru_kode, kriteria_kode, nilai)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE nilai = ?`,
    [teacherCode, criterionCode, value, value],
  )
}

export function createAssessmentRepository(db) {
  return {
    async list(query) {
      const { page, limit, offset } = parseListOptions(
        query,
        ASSESSMENT_SORT_COLUMNS,
        'code',
      )
      const filters = []
      const params = []

      for (const [field, column, label] of [
        ['teacherCode', 'guru_kode', 'teacherCode'],
        ['criterionCode', 'kriteria_kode', 'criterionCode'],
      ]) {
        const value = query[field]
        if (value === undefined) continue
        if (typeof value !== 'string' || value.length === 0 || value.length > 20) {
          throw new ApiError(
            400,
            'VALIDATION_ERROR',
            `Parameter ${label} tidak valid.`,
          )
        }
        filters.push(`${column} = ?`)
        params.push(value)
      }

      const whereClause = filters.length > 0 ? `WHERE ${filters.join(' AND ')}` : ''
      const [countRows] = await db.execute(
        `SELECT COUNT(*) AS total FROM penilaian ${whereClause}`,
        params,
      )
      const [rows] = await db.execute(
        `SELECT guru_kode, kriteria_kode, nilai
         FROM penilaian ${whereClause}
         ORDER BY guru_kode ASC, kriteria_kode ASC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset],
      )

      return {
        items: rows.map(mapAssessment),
        totalItems: Number(countRows[0].total),
        page,
        limit,
      }
    },

    async matrix() {
      return withTransaction(db, async (connection) => {
        const [teacherRows] = await connection.execute(
          'SELECT kode, nama, status FROM guru ORDER BY kode ASC',
        )
        const [criterionRows] = await connection.execute(
          'SELECT kode, nama, bobot, tipe FROM kriteria ORDER BY kode ASC',
        )
        const [assessmentRows] = await connection.execute(
          `SELECT guru_kode, kriteria_kode, nilai
           FROM penilaian
           ORDER BY guru_kode ASC, kriteria_kode ASC`,
        )

        const valuesByTeacher = new Map()
        for (const row of assessmentRows) {
          if (!valuesByTeacher.has(row.guru_kode)) {
            valuesByTeacher.set(row.guru_kode, new Map())
          }
          valuesByTeacher
            .get(row.guru_kode)
            .set(row.kriteria_kode, Number(row.nilai))
        }

        return {
          teachers: teacherRows.map((row) => ({
            code: row.kode,
            name: row.nama,
            status: row.status,
          })),
          criteria: criterionRows.map((row) => ({
            code: row.kode,
            name: row.nama,
            weight: Number(row.bobot),
            type: row.tipe,
          })),
          values: teacherRows.map((teacher) => ({
            teacherCode: teacher.kode,
            values: Object.fromEntries(
              criterionRows.map((criterion) => [
                criterion.kode,
                valuesByTeacher.get(teacher.kode)?.get(criterion.kode) ?? null,
              ]),
            ),
          })),
        }
      })
    },

    async upsertOne(teacherCode, criterionCode, value) {
      return withTransaction(db, async (connection) => {
        await requireTeacher(connection, teacherCode)
        await requireCriterion(connection, criterionCode)
        await upsertValue(connection, teacherCode, criterionCode, value)
        return { teacherCode, criterionCode, value }
      })
    },

    async upsertMany(teacherCode, values) {
      return withTransaction(db, async (connection) => {
        await requireTeacher(connection, teacherCode)

        const criterionCodes = values.map((entry) => entry.criterionCode)
        const placeholders = criterionCodes.map(() => '?').join(', ')
        const [criteriaRows] = await connection.execute(
          `SELECT kode FROM kriteria WHERE kode IN (${placeholders})`,
          criterionCodes,
        )
        const foundCodes = new Set(criteriaRows.map((row) => row.kode))
        const missingCode = criterionCodes.find((code) => !foundCodes.has(code))
        if (missingCode) {
          throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Kriteria tidak ditemukan.')
        }

        for (const entry of values) {
          await upsertValue(
            connection,
            teacherCode,
            entry.criterionCode,
            entry.value,
          )
        }
        return { teacherCode, values }
      })
    },
  }
}

export { MAX_VALUE as MAX_ASSESSMENT_VALUE }
