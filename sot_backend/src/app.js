import express from 'express'
import cors from 'cors'
import { errorHandler } from './error-handler.js'
import { ApiError } from './errors.js'
import { createAuthRouter } from './routes/auth.routes.js'
import { createRequireAuth } from './auth/auth-middleware.js'
import { createTokenService } from './auth/token-service.js'
import { createCriteriaRouter } from './routes/criteria.routes.js'
import { createTeachersRouter } from './routes/teachers.routes.js'
import { createAssessmentsRouter } from './routes/assessments.routes.js'
import { createAnalysisRouter } from './routes/analysis.routes.js'

export function createApp({
  db,
  authSecret,
  accessTokenTtlSeconds,
  corsOrigins = [],
}) {
  if (!db || typeof db.query !== 'function') {
    throw new TypeError('A database pool with a query method is required.')
  }
  if (typeof db.execute !== 'function') {
    throw new TypeError('A database pool with an execute method is required.')
  }

  const app = express()
  app.disable('x-powered-by')
  app.use(
    cors({
      origin(origin, callback) {
        callback(null, origin === undefined || corsOrigins.includes(origin))
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Authorization', 'Content-Type'],
      maxAge: 600,
    }),
  )
  app.use(express.json({ limit: '16kb' }))
  const tokenService = createTokenService(authSecret, accessTokenTtlSeconds)
  const requireAuth = createRequireAuth({ db, tokenService })
  app.use(
    '/api/v1/auth',
    createAuthRouter({ db, tokenService, requireAuth, accessTokenTtlSeconds }),
  )
  app.use('/api/v1/teachers', requireAuth, createTeachersRouter({ db }))
  app.use('/api/v1/criteria', requireAuth, createCriteriaRouter({ db }))
  app.use('/api/v1/assessments', requireAuth, createAssessmentsRouter({ db }))
  app.use('/api/v1', createAnalysisRouter({ db, requireAuth }))

  app.get('/api/v1/health', async (request, response, next) => {
    try {
      await db.query('SELECT 1')
      return response.status(200).json({
        data: { status: 'ok', database: 'ok' },
      })
    } catch {
      return next(
        new ApiError(
          503,
          'DATABASE_UNAVAILABLE',
          'Layanan database tidak tersedia.',
        ),
      )
    }
  })

  app.use((request, response, next) => {
    next(new ApiError(404, 'RESOURCE_NOT_FOUND', 'Endpoint tidak ditemukan.'))
  })
  app.use(errorHandler)

  return app
}
