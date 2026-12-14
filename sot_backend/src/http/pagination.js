import { ApiError } from '../errors.js'

function parseInteger(value, name, fallback, maximum = Number.MAX_SAFE_INTEGER) {
  if (value === undefined) return fallback
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw new ApiError(400, 'VALIDATION_ERROR', `Parameter ${name} tidak valid.`)
  }

  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new ApiError(400, 'VALIDATION_ERROR', `Parameter ${name} tidak valid.`)
  }
  return parsed
}

export function parseListOptions(query, sortColumns, defaultSort) {
  const page = parseInteger(query.page, 'page', 1)
  const limit = parseInteger(query.limit, 'limit', 20, 100)
  const sort = query.sort === undefined ? defaultSort : query.sort

  if (typeof sort !== 'string' || !Object.hasOwn(sortColumns, sort)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Parameter sort tidak valid.')
  }
  if (typeof query.order !== 'undefined' && typeof query.order !== 'string') {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Parameter order tidak valid.')
  }
  const order = query.order === undefined ? 'asc' : query.order.toLowerCase()
  if (!['asc', 'desc'].includes(order)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Parameter order tidak valid.')
  }

  const offset = (page - 1) * limit
  if (!Number.isSafeInteger(offset)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Parameter page terlalu besar.')
  }

  return { page, limit, offset, sortColumn: sortColumns[sort], order }
}

export function parseSearchQuery(value) {
  if (value === undefined) return ''
  if (typeof value !== 'string' || value.length > 200) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Parameter q tidak valid.')
  }
  return value.trim()
}

export function paginationMeta(page, limit, totalItems) {
  return {
    page,
    limit,
    totalItems,
    totalPages: Math.ceil(totalItems / limit),
  }
}
