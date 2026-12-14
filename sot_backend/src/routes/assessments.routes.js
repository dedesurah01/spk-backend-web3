import express from 'express'
import { ApiError } from '../errors.js'
import { paginationMeta } from '../http/pagination.js'
import {
  createAssessmentRepository,
  MAX_ASSESSMENT_VALUE,
} from '../repositories/assessment.repository.js'

const ALLOWED_LIST_QUERY = ['teacherCode', 'criterionCode', 'page', 'limit']
const MAX_CODE_LENGTH = 20

function assertOnlyKeys(value, allowedKeys, description) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !allowedKeys.includes(key))
  ) {
    throw new ApiError(400, 'VALIDATION_ERROR', `${description} tidak valid.`)
  }
}

function validateCode(value, fieldName) {
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.trim().length > MAX_CODE_LENGTH
  ) {
    throw new ApiError(400, 'VALIDATION_ERROR', `${fieldName} tidak valid.`)
  }
  return value.trim()
}

function validateValue(value) {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > MAX_ASSESSMENT_VALUE ||
    Number(value.toFixed(2)) !== value
  ) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Nilai harus berupa angka nonnegatif dengan maksimum dua angka desimal.',
    )
  }
  return value
}

function validateSingleBody(body) {
  assertOnlyKeys(body, ['value'], 'Body penilaian')
  if (!Object.hasOwn(body, 'value')) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Nilai wajib diisi.')
  }
  return validateValue(body.value)
}

function validateBulkBody(body) {
  assertOnlyKeys(body, ['teacherCode', 'values'], 'Body penilaian')
  const teacherCode = validateCode(body.teacherCode, 'Kode guru')
  if (!Array.isArray(body.values) || body.values.length === 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Array values wajib berisi minimal satu nilai.',
    )
  }

  const seenCodes = new Set()
  const values = body.values.map((entry) => {
    assertOnlyKeys(entry, ['criterionCode', 'value'], 'Item penilaian')
    const criterionCode = validateCode(entry.criterionCode, 'Kode kriteria')
    if (seenCodes.has(criterionCode)) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        'Kode kriteria tidak boleh berulang dalam satu request.',
      )
    }
    seenCodes.add(criterionCode)
    return { criterionCode, value: validateValue(entry.value) }
  })

  return { teacherCode, values }
}

export function createAssessmentsRouter({ db }) {
  const router = express.Router()
  const repository = createAssessmentRepository(db)

  router.get('/matrix', async (request, response) => {
    const matrix = await repository.matrix()
    return response.status(200).json({ data: matrix })
  })

  router.get('/', async (request, response) => {
    if (Object.keys(request.query).some((key) => !ALLOWED_LIST_QUERY.includes(key))) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        'Query berisi parameter yang tidak dikenal.',
      )
    }

    const result = await repository.list(request.query)
    return response.status(200).json({
      data: result.items,
      meta: {
        pagination: paginationMeta(
          result.page,
          result.limit,
          result.totalItems,
        ),
      },
    })
  })

  router.put('/bulk', async (request, response) => {
    const { teacherCode, values } = validateBulkBody(request.body)
    const saved = await repository.upsertMany(teacherCode, values)
    return response.status(200).json({ data: saved })
  })

  router.put('/:teacherCode/:criterionCode', async (request, response) => {
    const teacherCode = validateCode(request.params.teacherCode, 'Kode guru')
    const criterionCode = validateCode(
      request.params.criterionCode,
      'Kode kriteria',
    )
    const value = validateSingleBody(request.body)
    const saved = await repository.upsertOne(
      teacherCode,
      criterionCode,
      value,
    )
    return response.status(200).json({ data: saved })
  })

  return router
}
