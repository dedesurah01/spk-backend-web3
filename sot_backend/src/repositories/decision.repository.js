import { withTransaction } from '../database/transaction.js'

export function createDecisionRepository(db) {
  return {
    async snapshot() {
      return withTransaction(db, async (connection) => {
        const [teacherRows] = await connection.execute(
          `SELECT kode, nama, status
           FROM guru
           ORDER BY kode ASC`,
        )
        const [criterionRows] = await connection.execute(
          `SELECT kode, nama, bobot, tipe
           FROM kriteria
           ORDER BY kode ASC`,
        )
        const [assessmentRows] = await connection.execute(
          `SELECT guru_kode, kriteria_kode, nilai
           FROM penilaian
           ORDER BY guru_kode ASC, kriteria_kode ASC`,
        )

        return {
          teachers: teacherRows.map((row) => ({
            code: row.kode,
            name: row.nama,
            status: row.status,
          })),
          criteria: criterionRows.map((row) => ({
            code: row.kode,
            name: row.nama,
            weight: Number(row.bobot),
            type: row.tipe,
          })),
          assessments: assessmentRows.map((row) => ({
            teacherCode: row.guru_kode,
            criterionCode: row.kriteria_kode,
            value: Number(row.nilai),
          })),
        }
      })
    },
  }
}
