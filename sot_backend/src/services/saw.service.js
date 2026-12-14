import { ApiError } from '../errors.js'

function raiseSawError(code, message, details) {
  throw new ApiError(422, code, message, details)
}

function roundForResponse(value, precision) {
  return Number(value.toFixed(precision))
}

export function calculateSaw(snapshot) {
  const { teachers, criteria, assessments } = snapshot

  if (teachers.length === 0) {
    raiseSawError('SAW_NO_TEACHERS', 'Belum ada data guru.')
  }
  if (criteria.length === 0) {
    raiseSawError('SAW_NO_CRITERIA', 'Belum ada data kriteria.')
  }

  if (
    criteria.some(
      (criterion) =>
        !Number.isFinite(criterion.weight) || criterion.weight < 0,
    )
  ) {
    raiseSawError('SAW_INVALID_DATA', 'Bobot kriteria tidak valid.')
  }

  const totalWeight = criteria.reduce(
    (total, criterion) => total + criterion.weight,
    0,
  )
  if (!Number.isFinite(totalWeight)) {
    raiseSawError('SAW_INVALID_DATA', 'Total bobot tidak dapat dihitung.')
  }
  if (totalWeight <= 0) {
    raiseSawError('SAW_ZERO_TOTAL_WEIGHT', 'Total bobot harus lebih dari nol.')
  }

  const valuesByTeacher = new Map()
  for (const assessment of assessments) {
    if (!Number.isFinite(assessment.value) || assessment.value < 0) {
      raiseSawError('SAW_INVALID_DATA', 'Terdapat nilai penilaian yang tidak valid.')
    }
    if (!valuesByTeacher.has(assessment.teacherCode)) {
      valuesByTeacher.set(assessment.teacherCode, new Map())
    }
    valuesByTeacher
      .get(assessment.teacherCode)
      .set(assessment.criterionCode, assessment.value)
  }

  const missingValues = []
  for (const teacher of teachers) {
    for (const criterion of criteria) {
      if (!valuesByTeacher.get(teacher.code)?.has(criterion.code)) {
        missingValues.push({
          field: 'assessments',
          message: 'Nilai untuk pasangan guru-kriteria belum diisi.',
          teacherCode: teacher.code,
          criterionCode: criterion.code,
        })
      }
    }
  }
  if (missingValues.length > 0) {
    raiseSawError(
      'ASSESSMENT_INCOMPLETE',
      `Penilaian belum lengkap pada ${missingValues.length} pasangan guru-kriteria.`,
      missingValues.slice(0, 50),
    )
  }

  const normalizedByTeacher = new Map(
    teachers.map((teacher) => [teacher.code, new Map()]),
  )
  for (const criterion of criteria) {
    const values = teachers.map((teacher) =>
      valuesByTeacher.get(teacher.code).get(criterion.code),
    )

    if (criterion.type === 'Benefit') {
      const maximum = values.reduce(
        (current, value) => Math.max(current, value),
        0,
      )
      if (maximum === 0) {
        raiseSawError(
          'SAW_BENEFIT_MAX_ZERO',
          `Nilai maksimum kriteria benefit "${criterion.name}" adalah nol.`,
          [{ field: 'criterionCode', message: criterion.code }],
        )
      }
      teachers.forEach((teacher, index) => {
        normalizedByTeacher.get(teacher.code).set(
          criterion.code,
          values[index] / maximum,
        )
      })
    } else if (criterion.type === 'Cost') {
      const zeroIndex = values.findIndex((value) => value === 0)
      if (zeroIndex !== -1) {
        raiseSawError(
          'SAW_COST_VALUE_ZERO',
          `Nilai nol tidak dapat digunakan pada kriteria cost "${criterion.name}".`,
          [
            {
              field: 'assessment',
              message: 'Nilai cost tidak boleh nol untuk normalisasi.',
              teacherCode: teachers[zeroIndex].code,
              criterionCode: criterion.code,
            },
          ],
        )
      }
      const minimum = values.reduce(
        (current, value) => Math.min(current, value),
        Number.POSITIVE_INFINITY,
      )
      teachers.forEach((teacher, index) => {
        normalizedByTeacher.get(teacher.code).set(
          criterion.code,
          minimum / values[index],
        )
      })
    } else {
      raiseSawError(
        'SAW_INVALID_DATA',
        `Tipe kriteria "${criterion.name}" tidak valid.`,
        [{ field: 'criterionCode', message: criterion.code }],
      )
    }
  }

  const decisionMatrix = teachers.map((teacher) => ({
    teacherCode: teacher.code,
    values: Object.fromEntries(
      criteria.map((criterion) => [
        criterion.code,
        valuesByTeacher.get(teacher.code).get(criterion.code),
      ]),
    ),
  }))
  const normalizedMatrix = teachers.map((teacher) => ({
    teacherCode: teacher.code,
    values: Object.fromEntries(
      criteria.map((criterion) => [
        criterion.code,
        normalizedByTeacher.get(teacher.code).get(criterion.code),
      ]),
    ),
  }))

  const ranking = teachers
    .map((teacher) => ({
      teacherCode: teacher.code,
      teacherName: teacher.name,
      score: criteria.reduce(
        (score, criterion) =>
          score +
          (criterion.weight / totalWeight) *
            normalizedByTeacher.get(teacher.code).get(criterion.code),
        0,
      ),
    }))
    .sort((left, right) => {
      if (left.score !== right.score) return right.score - left.score
      if (left.teacherCode < right.teacherCode) return -1
      if (left.teacherCode > right.teacherCode) return 1
      return 0
    })
    .map((row, index) => ({ rank: index + 1, ...row }))

  return {
    totalWeight,
    criteriaWeights: criteria.map((criterion) => ({
      criterionCode: criterion.code,
      weight: criterion.weight,
      normalizedWeight: criterion.weight / totalWeight,
    })),
    decisionMatrix,
    normalizedMatrix,
    ranking,
  }
}

export function formatSawResult(result, precision = 6) {
  return {
    totalWeight: result.totalWeight,
    criteriaWeights: result.criteriaWeights.map((item) => ({
      ...item,
      normalizedWeight: roundForResponse(item.normalizedWeight, precision),
    })),
    decisionMatrix: result.decisionMatrix,
    normalizedMatrix: result.normalizedMatrix.map((row) => ({
      teacherCode: row.teacherCode,
      values: Object.fromEntries(
        Object.entries(row.values).map(([code, value]) => [
          code,
          roundForResponse(value, precision),
        ]),
      ),
    })),
    ranking: result.ranking.map((row) => ({
      ...row,
      score: roundForResponse(row.score, precision),
    })),
  }
}

export function buildDashboard(snapshot) {
  const valuesByTeacher = new Map()
  for (const assessment of snapshot.assessments) {
    if (!valuesByTeacher.has(assessment.teacherCode)) {
      valuesByTeacher.set(assessment.teacherCode, new Set())
    }
    valuesByTeacher.get(assessment.teacherCode).add(assessment.criterionCode)
  }

  const completedAssessmentCount =
    snapshot.criteria.length === 0
      ? 0
      : snapshot.teachers.filter((teacher) =>
          snapshot.criteria.every((criterion) =>
            valuesByTeacher.get(teacher.code)?.has(criterion.code),
          ),
        ).length

  let ranking
  try {
    ranking = {
      ready: true,
      top: formatSawResult(calculateSaw(snapshot)).ranking.slice(0, 5),
    }
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 422) throw error
    ranking = {
      ready: false,
      errors: [
        {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        },
      ],
    }
  }

  return {
    teacherCount: snapshot.teachers.length,
    criterionCount: snapshot.criteria.length,
    assessmentCount: snapshot.assessments.length,
    completedAssessmentCount,
    ranking,
  }
}
