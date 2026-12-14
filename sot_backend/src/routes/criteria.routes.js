import express from 'express'
import { paginationMeta } from '../http/pagination.js'
import { ApiError } from '../errors.js'
import { createCriteriaRepository } from '../repositories/criteria.repository.js'

const CRITERION_TYPES = ['Benefit', 'Cost']
const MAX_WEIGHT = 99999999.99

function assertBody(body, allowedFields) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Body request tidak valid.')
  }
  if (Object.keys(body).some((field) => !allowedFields.includes(field))) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Body berisi field yang tidak dikenal.')
  }
}

function validateCode(code) {
  if (typeof code !== 'string' || code.length === 0 || code.length > 20) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Kode kriteria tidak valid.')
  }
  return code
}

function validateName(name) {
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Nama kriteria tidak valid.')
  }
  return name.trim()
}

function validateWeight(weight) {
  if (
    typeof weight !== 'number' ||
    !Number.isFinite(weight) ||
    weight < 0 ||
    weight > MAX_WEIGHT ||
    Number(weight.toFixed(2)) !== weight
  ) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Bobot kriteria tidak valid.')
  }
  return weight
}

function validateType(type) {
  if (!CRITERION_TYPES.includes(type)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Tipe kriteria tidak valid.')
  }
  return type
}

function validateCreateBody(body) {
  assertBody(body, ['code', 'name', 'weight', 'type'])
  const code = typeof body.code === 'string' ? body.code.trim() : ''
  if (!code || code.length > 20) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Kode kriteria wajib diisi.')
  }
  return {
    code,
    name: validateName(body.name),
    weight: validateWeight(body.weight),
    type: Object.hasOwn(body, 'type') ? validateType(body.type) : 'Benefit',
  }
}

function validatePatchBody(body) {
  assertBody(body, ['name', 'weight', 'type'])
  if (Object.keys(body).length === 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Body perubahan tidak boleh kosong.')
  }
  const changes = {}
  if (Object.hasOwn(body, 'name')) changes.name = validateName(body.name)
  if (Object.hasOwn(body, 'weight')) changes.weight = validateWeight(body.weight)
  if (Object.hasOwn(body, 'type')) changes.type = validateType(body.type)
  return changes
}

export function createCriteriaRouter({ db }) {
  const router = express.Router()
  const repository = createCriteriaRepository(db)

  router.get('/', async (request, response) => {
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

  router.post('/', async (request, response) => {
    const criterion = validateCreateBody(request.body)
    const created = await repository.create(criterion)
    return response.status(201).json({ data: created })
  })

  router.get('/:code', async (request, response, next) => {
    const criterion = await repository.findByCode(
      validateCode(request.params.code),
    )
    if (!criterion) {
      return next(
        new ApiError(404, 'RESOURCE_NOT_FOUND', 'Kriteria tidak ditemukan.'),
      )
    }
    return response.status(200).json({ data: criterion })
  })

  router.patch('/:code', async (request, response, next) => {
    const code = validateCode(request.params.code)
    const updated = await repository.update(
      code,
      validatePatchBody(request.body),
    )
    if (!updated) {
      return next(
        new ApiError(404, 'RESOURCE_NOT_FOUND', 'Kriteria tidak ditemukan.'),
      )
    }
    return response.status(200).json({ data: updated })
  })

  router.delete('/:code', async (request, response, next) => {
    const deleted = await repository.delete(validateCode(request.params.code))
    if (!deleted) {
      return next(
        new ApiError(404, 'RESOURCE_NOT_FOUND', 'Kriteria tidak ditemukan.'),
      )
    }
    return response.status(204).end()
  })

  return router
}
