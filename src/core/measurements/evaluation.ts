// Rating results against reference ranges (docs/SPEC.md §8.5).

import type { Sex } from '../types'
import { DEFAULT_RANGES } from './defaults'
import { round1 } from './format'
import { measurementById } from './registry'
import type { MeasurementResult, RangeSex, RangeValues, ReferenceRange, Status } from './types'

export interface ResolvedRange {
  range: ReferenceRange
  origin: 'clinic' | 'default'
  /** Clinic rows count as validated; defaults carry their own flag. */
  validated: boolean
  sourceNote?: string
}

export interface EvaluatedResult extends MeasurementResult {
  status: Status
  /** The range used for the rating (stored in the finalize snapshot). */
  range: ResolvedRange | null
}

/**
 * The range for a patient. Each (measurement, sex) cell is the clinic's row if there is one,
 * otherwise the default; a sex-specific cell beats `any`. Other and unspecified sex use `any`.
 */
export function resolveRange(
  measurementId: string,
  sex: Sex,
  overrides: readonly ReferenceRange[] = [],
): ResolvedRange | null {
  const cell = (rangeSex: RangeSex): ResolvedRange | null => {
    const clinic = overrides.find((r) => r.measurementId === measurementId && r.sex === rangeSex)
    if (clinic) return { range: clinic, origin: 'clinic', validated: true }
    const fallback = DEFAULT_RANGES.find(
      (r) => r.measurementId === measurementId && r.sex === rangeSex,
    )
    return fallback
      ? {
          range: fallback,
          origin: 'default',
          validated: fallback.validated,
          sourceNote: fallback.sourceNote,
        }
      : null
  }
  return ((sex === 'male' || sex === 'female') && cell(sex)) || cell('any')
}

const within = (v: number, lo: number | undefined, hi: number | undefined): boolean =>
  (lo === undefined || v >= lo) && (hi === undefined || v <= hi)

/**
 * normal inside the normal range, borderline inside the enclosing borderline range, otherwise
 * abnormal. Rates the value as displayed (1 decimal); symmetric measurements use abs(value).
 * Unrated when there is no value or no normal bound at all.
 */
export function rate(value: number | null, range: RangeValues | null, symmetric: boolean): Status {
  if (value === null || !range) return 'unrated'
  const { normalMin, normalMax } = range
  if (normalMin === undefined && normalMax === undefined) return 'unrated'
  const v = symmetric ? Math.abs(round1(value)) : round1(value)
  if (within(v, normalMin, normalMax)) return 'normal'
  if (within(v, range.borderlineMin ?? normalMin, range.borderlineMax ?? normalMax)) {
    return 'borderline'
  }
  return 'abnormal'
}

export function evaluateResults(
  results: readonly MeasurementResult[],
  patient: { sex: Sex; overrides?: readonly ReferenceRange[] },
): EvaluatedResult[] {
  return results.map((result) => {
    const range = resolveRange(result.measurementId, patient.sex, patient.overrides)
    const { symmetric } = measurementById(result.measurementId)
    return { ...result, range, status: rate(result.value, range?.range ?? null, symmetric) }
  })
}

/**
 * Why a clinic's reference range can't be used, or [] if it can: it needs a normal limit, the
 * minimum must not be above the maximum, a borderline limit needs the normal limit on its side
 * and must lie outside it, and symmetric measurements compare magnitudes, so their limits
 * can't be negative.
 */
export function rangeProblems(range: RangeValues, symmetric: boolean): string[] {
  const { normalMin, normalMax, borderlineMin, borderlineMax } = range
  const problems: string[] = []
  if (normalMin === undefined && normalMax === undefined) {
    problems.push('Set a normal minimum, a normal maximum or both.')
  }
  if (normalMin !== undefined && normalMax !== undefined && normalMin > normalMax) {
    problems.push('The normal minimum is above the normal maximum.')
  }
  if (borderlineMin !== undefined) {
    if (normalMin === undefined) problems.push('A borderline minimum needs a normal minimum.')
    else if (borderlineMin > normalMin) {
      problems.push('The borderline minimum must be at or below the normal minimum.')
    }
  }
  if (borderlineMax !== undefined) {
    if (normalMax === undefined) problems.push('A borderline maximum needs a normal maximum.')
    else if (borderlineMax < normalMax) {
      problems.push('The borderline maximum must be at or above the normal maximum.')
    }
  }
  if (
    symmetric &&
    [normalMin, normalMax, borderlineMin, borderlineMax].some((v) => v !== undefined && v < 0)
  ) {
    problems.push(
      'This measurement compares sizes (left and right alike), so limits can’t be negative.',
    )
  }
  return problems
}
