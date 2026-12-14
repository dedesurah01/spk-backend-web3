import { parseListOptions } from '../http/pagination.js'

const SORT_COLUMNS = {
  code: 'kode',
  name: 'nama',
  weight: 'bobot',
}

function toIsoString(value) {
  if (value == null) return null
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

function mapCriterion(row) {
  return {
    code: row.kode,
    name: row.nama,
    weight: Number(row.bobot),
    type: row.tipe,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  }
}

export function createCriteriaRepository(db) {
  return {
    async list(query) {
      const { page, limit, offset, sortColumn, order } = parseListOptions(
        query,
        SORT_COLUMNS,
        'code',
      )
      const [countRows] = await db.execute(
        'SELECT COUNT(*) AS total FROM kriteria',
      )
      const [rows] = await db.execute(
        `SELECT kode, nama, bobot, tipe, created_at, updated_at
         FROM kriteria
         ORDER BY ${sortColumn} ${order}
         LIMIT ? OFFSET ?`,
        [limit, offset],
      )

      return {
        items: rows.map(mapCriterion),
        totalItems: Number(countRows[0].total),
        page,
        limit,
      }
    },

    async findByCode(code) {
      const [rows] = await db.execute(
        `SELECT kode, nama, bobot, tipe, created_at, updated_at
         FROM kriteria WHERE kode = ? LIMIT 1`,
        [code],
      )
      return rows[0] ? mapCriterion(rows[0]) : null
    },

    async create(criterion) {
      await db.execute(
        `INSERT INTO kriteria (kode, nama, bobot, tipe)
         VALUES (?, ?, ?, ?)`,
        [criterion.code, criterion.name, criterion.weight, criterion.type],
      )
      return this.findByCode(criterion.code)
    },

    async update(code, changes) {
      const columns = { name: 'nama', weight: 'bobot', type: 'tipe' }
      const entries = Object.entries(changes)
      const assignments = entries.map(([field]) => `${columns[field]} = ?`)
      const values = entries.map(([, value]) => value)

      await db.execute(
        `UPDATE kriteria
         SET ${assignments.join(', ')}, updated_at = CURRENT_TIMESTAMP(3)
         WHERE kode = ?`,
        [...values, code],
      )
      return this.findByCode(code)
    },

    async delete(code) {
      const [result] = await db.execute(
        'DELETE FROM kriteria WHERE kode = ?',
        [code],
      )
      return result.affectedRows > 0
    },
  }
}
