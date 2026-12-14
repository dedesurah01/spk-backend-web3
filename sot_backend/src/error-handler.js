import { ApiError } from './errors.js'

export function errorHandler(error, request, response, next) {
  if (response.headersSent) {
    return next(error)
  }

  let status = 500
  let code = 'INTERNAL_SERVER_ERROR'
  let message = 'Terjadi kesalahan internal.'

  if (error instanceof ApiError) {
    status = error.status
    code = error.code
    message = error.message
  } else if (error?.type === 'entity.parse.failed') {
    status = 400
    code = 'INVALID_JSON'
    message = 'Body JSON tidak valid.'
  } else if (error?.type === 'entity.too.large') {
    status = 413
    code = 'PAYLOAD_TOO_LARGE'
    message = 'Ukuran request terlalu besar.'
  } else if (error?.code === 'ER_DUP_ENTRY') {
    status = 409
    code = 'DUPLICATE_RESOURCE'
    message = 'Resource dengan kode tersebut sudah ada.'
  } else if (
    [
      'ECONNREFUSED',
      'ECONNRESET',
      'ETIMEDOUT',
      'PROTOCOL_CONNECTION_LOST',
      'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR',
      'POOL_CLOSED',
      'ER_ACCESS_DENIED_ERROR',
      'ER_BAD_DB_ERROR',
      'ER_CON_COUNT_ERROR',
      'ER_SERVER_SHUTDOWN',
    ].includes(error?.code)
  ) {
    status = 503
    code = 'DATABASE_UNAVAILABLE'
    message = 'Layanan database tidak tersedia.'
  } else {
    console.error(`Unhandled API error for ${request.method} ${request.path}.`)
  }

  return response.status(status).json({
    error: {
      code,
      message,
      ...(error instanceof ApiError && error.details
        ? { details: error.details }
        : {}),
    },
  })
}
