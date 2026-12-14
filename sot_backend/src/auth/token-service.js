import { jwtVerify, SignJWT } from 'jose'
import { ApiError } from '../errors.js'

const TOKEN_ISSUER = 'spk-nurul-fikri-backend'
const TOKEN_AUDIENCE = 'spk-nurul-fikri-client'

export function createTokenService(secret, ttlSeconds) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('JWT signing secret must be at least 32 bytes.')
  }
  if (!Number.isInteger(ttlSeconds) || ttlSeconds < 60 || ttlSeconds > 86400) {
    throw new Error('JWT lifetime must be between 60 and 86400 seconds.')
  }

  const key = new TextEncoder().encode(secret)

  return {
    async sign(userId) {
      return new SignJWT({})
        .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
        .setSubject(String(userId))
        .setIssuer(TOKEN_ISSUER)
        .setAudience(TOKEN_AUDIENCE)
        .setIssuedAt()
        .setExpirationTime(`${ttlSeconds}s`)
        .sign(key)
    },

    async verify(token) {
      try {
        const { payload } = await jwtVerify(token, key, {
          algorithms: ['HS256'],
          issuer: TOKEN_ISSUER,
          audience: TOKEN_AUDIENCE,
        })
        if (typeof payload.sub !== 'string' || !/^\d+$/.test(payload.sub)) {
          throw new ApiError(401, 'AUTH_INVALID_TOKEN', 'Token tidak valid.')
        }
        return { userId: payload.sub }
      } catch (error) {
        if (error instanceof ApiError) throw error
        if (error?.code === 'ERR_JWT_EXPIRED') {
          throw new ApiError(401, 'AUTH_TOKEN_EXPIRED', 'Token telah kedaluwarsa.')
        }
        throw new ApiError(401, 'AUTH_INVALID_TOKEN', 'Token tidak valid.')
      }
    },
  }
}
