import { ApiError } from '../errors.js'

export function createRequireAuth({ db, tokenService }) {
  return async (request, response, next) => {
    const match = /^Bearer\s+([^\s]+)$/i.exec(
      request.get('authorization') || '',
    )
    if (!match || match[1].length > 4096) {
      return next(
        new ApiError(401, 'AUTH_INVALID_TOKEN', 'Token tidak valid.'),
      )
    }

    let token
    try {
      token = await tokenService.verify(match[1])
    } catch (error) {
      return next(error)
    }

    let rows
    try {
      ;[rows] = await db.execute(
        `SELECT id, name, email, status
         FROM admin_users
         WHERE id = ? AND status = 'Aktif'
         LIMIT 1`,
        [token.userId],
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
    if (!user || !Number.isSafeInteger(Number(user.id))) {
      return next(
        new ApiError(401, 'AUTH_INVALID_TOKEN', 'Token tidak valid.'),
      )
    }

    request.authUser = {
      id: Number(user.id),
      name: user.name,
      email: user.email,
    }
    return next()
  }
}
