import { parseListOptions, parseSearchQuery } from '../http/pagination.js'
import { ApiError } from '../errors.js'

const SORT_COLUMNS = {
  code: 'kode',
  name: 'nama',
  createdAt: 'created_at',
}

function toIsoString(value) {
  if (value == null) return null
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

function mapTeacher(row) {
  return {
    code: row.kode,
    name: row.nama,
    email: row.email,
    status: row.status,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  }
}

export function createTeacherRepository(db) {
  return {
    async list(query) {
      const { page, limit, offset, sortColumn, order } = parseListOptions(
        query,
        SORT_COLUMNS,
        'code',
      )
      const search = parseSearchQuery(query.q)
      const filters = []
      const params = []

      if (search) {
        filters.push('(nama LIKE ? OR kode LIKE ? OR email LIKE ?)')
        const pattern = `%${search}%`
        params.push(pattern, pattern, pattern)
      }
      if (query.status !== undefined) {
        if (
          typeof query.status !== 'string' ||
          !['Aktif', 'Nonaktif'].includes(query.status)
        ) {
          throw new ApiError(
            400,
            'VALIDATION_ERROR',
            'Parameter status tidak valid.',
          )
        }
        filters.push('status = ?')
        params.push(query.status)
      }

      const whereClause = filters.length > 0 ? `WHERE ${filters.join(' AND ')}` : ''
      const [countRows] = await db.execute(
        `SELECT COUNT(*) AS total FROM guru ${whereClause}`,
        params,
      )
      const [rows] = await db.execute(
        `SELECT kode, nama, email, status, created_at, updated_at
         FROM guru ${whereClause}
         ORDER BY ${sortColumn} ${order}
         LIMIT ? OFFSET ?`,
        [...params, limit, offset],
      )

      return {
        items: rows.map(mapTeacher),
        totalItems: Number(countRows[0].total),
        page,
        limit,
      }
    },

    async findByCode(code) {
      const [rows] = await db.execute(
        `SELECT kode, nama, email, status, created_at, updated_at
         FROM guru WHERE kode = ? LIMIT 1`,
        [code],
      )
      return rows[0] ? mapTeacher(rows[0]) : null
    },

    async create(teacher) {
      await db.execute(
        `INSERT INTO guru (kode, nama, email, status)
         VALUES (?, ?, ?, ?)`,
        [teacher.code, teacher.name, teacher.email, teacher.status],
      )
      return this.findByCode(teacher.code)
    },

    async update(code, changes) {
      const columns = { name: 'nama', email: 'email', status: 'status' }
      const entries = Object.entries(changes)
      const assignments = entries.map(([field]) => `${columns[field]} = ?`)
      const values = entries.map(([, value]) => value)

      await db.execute(
        `UPDATE guru
         SET ${assignments.join(', ')}, updated_at = CURRENT_TIMESTAMP(3)
         WHERE kode = ?`,
        [...values, code],
      )
      return this.findByCode(code)
    },

    async delete(code) {
      const [result] = await db.execute('DELETE FROM guru WHERE kode = ?', [code])
      return result.affectedRows > 0
    },
  }
}
