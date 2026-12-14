function requiredValue(env, name) {
  const value = env[name]?.trim()
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`)
  }
  return value
}

function positiveInteger(value, name) {
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Environment variable ${name} must be a positive integer.`)
  }
  return parsed
}

function tcpPort(value, name) {
  const parsed = positiveInteger(value, name)
  if (parsed > 65535) {
    throw new Error(`Environment variable ${name} must not exceed 65535.`)
  }
  return parsed
}

export function loadConfig(env = process.env) {
  const appPort = tcpPort(env.APP_PORT || '3000', 'APP_PORT')
  const dbPort = tcpPort(env.DB_PORT || '3306', 'DB_PORT')
  const connectionLimit = positiveInteger(
    env.DB_CONNECTION_LIMIT || '10',
    'DB_CONNECTION_LIMIT',
  )
  const database = {
    host: requiredValue(env, 'DB_HOST'),
    port: dbPort,
    user: requiredValue(env, 'DB_USER'),
    password: env.DB_PASSWORD || '',
    database: requiredValue(env, 'DB_NAME'),
    connectionLimit,
    allowPublicKeyRetrieval: env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true',
  }
  const jwtSecret = requiredValue(env, 'AUTH_JWT_SECRET')
  if (Buffer.byteLength(jwtSecret, 'utf8') < 32) {
    throw new Error('Environment variable AUTH_JWT_SECRET must be at least 32 bytes.')
  }
  const accessTokenTtlSeconds = positiveInteger(
    env.AUTH_ACCESS_TOKEN_TTL_SECONDS || '3600',
    'AUTH_ACCESS_TOKEN_TTL_SECONDS',
  )
  if (accessTokenTtlSeconds < 60 || accessTokenTtlSeconds > 86400) {
    throw new Error(
      'Environment variable AUTH_ACCESS_TOKEN_TTL_SECONDS must be between 60 and 86400.',
    )
  }
  const corsOrigins = [
    ...new Set(
      (env.CORS_ORIGINS || '')
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  ]
  for (const origin of corsOrigins) {
    let parsedOrigin
    try {
      parsedOrigin = new URL(origin)
    } catch {
      throw new Error('Environment variable CORS_ORIGINS contains an invalid origin.')
    }
    if (
      !['http:', 'https:'].includes(parsedOrigin.protocol) ||
      parsedOrigin.origin !== origin
    ) {
      throw new Error('Environment variable CORS_ORIGINS contains an invalid origin.')
    }
  }

  return {
    port: appPort,
    corsOrigins,
    database,
    auth: {
      jwtSecret,
      accessTokenTtlSeconds,
    },
  }
}
