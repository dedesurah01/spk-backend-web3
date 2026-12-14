import express from 'express'
import { paginationMeta } from '../http/pagination.js'
import { ApiError } from '../errors.js'
import { createTeacherRepository } from '../repositories/teacher.repository.js'

const TEACHER_STATUSES = ['Aktif', 'Nonaktif']
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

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
    throw new ApiError(400, 'VALIDATION_ERROR', 'Kode guru tidak valid.')
  }
  return code
}

function validateName(name) {
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Nama guru tidak valid.')
  }
  return name.trim()
}

function validateEmail(email) {
  if (email === undefined || email === null || email === '') return null
  if (typeof email !== 'string') {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Email guru tidak valid.')
  }
  const normalized = email.trim()
  if (normalized.length > 150 || !EMAIL_PATTERN.test(normalized)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Email guru tidak valid.')
  }
  return normalized
}

function validateStatus(status) {
  if (!TEACHER_STATUSES.includes(status)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Status guru tidak valid.')
  }
  return status
}

function validateCreateBody(body) {
  assertBody(body, ['code', 'name', 'email', 'status'])
  const code = typeof body.code === 'string' ? body.code.trim() : ''
  if (!code || code.length > 20) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Kode guru wajib diisi.')
  }
  return {
    code,
    name: validateName(body.name),
    email: validateEmail(body.email),
    status: Object.hasOwn(body, 'status')
      ? validateStatus(body.status)
      : 'Aktif',
  }
}

function validatePatchBody(body) {
  assertBody(body, ['name', 'email', 'status'])
  if (Object.keys(body).length === 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Body perubahan tidak boleh kosong.')
  }
  const changes = {}
  if (Object.hasOwn(body, 'name')) changes.name = validateName(body.name)
  if (Object.hasOwn(body, 'email')) changes.email = validateEmail(body.email)
  if (Object.hasOwn(body, 'status')) changes.status = validateStatus(body.status)
  return changes
}

export function createTeachersRouter({ db }) {
  const router = express.Router()
  const repository = createTeacherRepository(db)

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
    const teacher = validateCreateBody(request.body)
    const created = await repository.create(teacher)
    return response.status(201).json({ data: created })
  })

  router.get('/:code', async (request, response, next) => {
    const teacher = await repository.findByCode(validateCode(request.params.code))
    if (!teacher) {
      return next(new ApiError(404, 'RESOURCE_NOT_FOUND', 'Guru tidak ditemukan.'))
    }
    return response.status(200).json({ data: teacher })
  })

  router.patch('/:code', async (request, response, next) => {
    const code = validateCode(request.params.code)
    const updated = await repository.update(code, validatePatchBody(request.body))
    if (!updated) {
      return next(new ApiError(404, 'RESOURCE_NOT_FOUND', 'Guru tidak ditemukan.'))
    }
    return response.status(200).json({ data: updated })
  })

  router.delete('/:code', async (request, response, next) => {
    const deleted = await repository.delete(validateCode(request.params.code))
    if (!deleted) {
      return next(new ApiError(404, 'RESOURCE_NOT_FOUND', 'Guru tidak ditemukan.'))
    }
    return response.status(204).end()
  })

  return router
}
