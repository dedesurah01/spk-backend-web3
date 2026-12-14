import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import express from 'express'
import rateLimit from 'express-rate-limit'
import { ApiError } from '../errors.js'

const BCRYPT_COST = 12
const dummyPasswordHash = bcrypt.hash(
  randomBytes(32).toString('hex'),
  BCRYPT_COST,
)

function validateLoginBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Body login tidak valid.')
  }

  const unknownFields = Object.keys(body).filter(
    (field) => !['email', 'password'].includes(field),
  )
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = body.password

  if (
    unknownFields.length > 0 ||
    !email ||
    email.length > 150 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof password !== 'string' ||
    password.length === 0 ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Email atau password tidak valid.')
  }

  return { email, password }
}

export function createAuthRouter({
  db,
  tokenService,
  requireAuth,
  accessTokenTtlSeconds,
}) {
  const router = express.Router()

  router.post(
    '/login',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 10,
      standardHeaders: true,
      legacyHeaders: false,
      handler(request, response) {
        response.status(429).json({
          error: {
            code: 'RATE_LIMIT_EXCEEDED',
            message: 'Terlalu banyak percobaan login. Coba lagi nanti.',
          },
        })
      },
    }),
    async (request, response, next) => {
      try {
        const { email, password } = validateLoginBody(request.body)
        let rows
        try {
          ;[rows] = await db.execute(
            `SELECT id, name, email, password_hash, status
             FROM admin_users
             WHERE email = ?
             LIMIT 1`,
            [email],
          )
        } catch {
          return next(
            new ApiError(
              503,
              'DATABASE_UNAVAILABLE',
              'Layanan database tidak tersedia.',
            ),
          )
        }

        const user = rows[0]
        const passwordHash = user?.password_hash ?? (await dummyPasswordHash)
        const passwordMatches = await bcrypt.compare(password, passwordHash)
        if (!user || user.status !== 'Aktif' || !passwordMatches) {
          return next(
            new ApiError(
              401,
              'AUTH_INVALID_CREDENTIALS',
              'Email atau password salah.',
            ),
          )
        }

        const accessToken = await tokenService.sign(user.id)
        return response.status(200).json({
          data: {
            accessToken,
            tokenType: 'Bearer',
            expiresIn: accessTokenTtlSeconds,
            user: {
              id: Number(user.id),
              email: user.email,
              name: user.name,
            },
          },
        })
      } catch (error) {
        return next(error)
      }
    },
  )

  router.post('/logout', requireAuth, (request, response) =>
    response.status(204).end(),
  )

  router.get('/me', requireAuth, (request, response) =>
    response.status(200).json({ data: request.authUser }),
  )

  return router
}
