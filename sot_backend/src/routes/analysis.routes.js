import express from 'express'
import { ApiError } from '../errors.js'
import { createDecisionRepository } from '../repositories/decision.repository.js'
import {
  buildDashboard,
  calculateSaw,
  formatSawResult,
} from '../services/saw.service.js'

function parsePrecision(body) {
  if (body === undefined) return 6
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Body perhitungan tidak valid.')
  }
  if (Object.keys(body).some((field) => field !== 'precision')) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Body perhitungan berisi field yang tidak dikenal.',
    )
  }
  if (body.precision === undefined) return 6
  if (
    !Number.isInteger(body.precision) ||
    body.precision < 0 ||
    body.precision > 10
  ) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Precision harus berupa bilangan bulat dari 0 sampai 10.',
    )
  }
  return body.precision
}

export function createAnalysisRouter({ db, requireAuth }) {
  const router = express.Router()
  const repository = createDecisionRepository(db)

  router.get('/dashboard', requireAuth, async (request, response) => {
    const snapshot = await repository.snapshot()
    return response.status(200).json({ data: buildDashboard(snapshot) })
  })

  router.post('/saw/calculate', requireAuth, async (request, response) => {
    const precision = parsePrecision(request.body)
    const snapshot = await repository.snapshot()
    const result = formatSawResult(calculateSaw(snapshot), precision)
    return response.status(200).json({ data: result })
  })

  router.get('/results', requireAuth, async (request, response) => {
    const snapshot = await repository.snapshot()
    const result = formatSawResult(calculateSaw(snapshot))
    return response.status(200).json({ data: result })
  })

  return router
}
