// Comparison rules (docs/SPEC.md §8.5): `higher` means an increase is better, `lowerAbs` a
// smaller magnitude, `towardRange` closer to the normal range. A change under 1° (or 0.5 cm)
// counts as unchanged. Compares the values as displayed (1 decimal).

import { round1 } from './format'
import type { MeasurementDefinition, MeasurementResult, RangeValues, Unit } from './types'

export type Change = 'improved' | 'worse' | 'unchanged'

export const UNCHANGED_BELOW: Readonly<Record<Unit, number>> = { deg: 1, cm: 0.5 }

const distanceToRange = (v: number, lo: number | undefined, hi: number | undefined): number =>
  lo !== undefined && v < lo ? lo - v : hi !== undefined && v > hi ? v - hi : 0

/**
 * How `after` compares with `before`. Null when either value is missing, or when a
 * `towardRange` measurement has no normal range to move toward.
 */
export function compareValues(
  def: Pick<MeasurementDefinition, 'better' | 'unit' | 'symmetric'>,
  before: number | null,
  after: number | null,
  range?: RangeValues | null,
): Change | null {
  if (before === null || after === null) return null

  // Lower score is better; the threshold applies to the change in score.
  let score: (v: number) => number
  switch (def.better) {
    case 'higher':
      score = (v) => -v
      break
    case 'lowerAbs':
      score = Math.abs
      break
    case 'towardRange': {
      const lo = range?.normalMin
      const hi = range?.normalMax
      if (lo === undefined && hi === undefined) return null
      score = (v) => distanceToRange(def.symmetric ? Math.abs(v) : v, lo, hi)
      break
    }
  }

  const delta = round1(score(round1(after)) - score(round1(before)))
  if (Math.abs(delta) < UNCHANGED_BELOW[def.unit]) return 'unchanged'
  return delta < 0 ? 'improved' : 'worse'
}

export interface BilateralPair<T extends MeasurementResult> {
  measurementId: string
  right: T
  left: T
  /** R − L of the displayed values; null if either side is missing. */
  difference: number | null
}

/** Right-vs-left rows for bilateral measurements, in result order. */
export function bilateralPairs<T extends MeasurementResult>(
  results: readonly T[],
): BilateralPair<T>[] {
  const lefts = new Map(results.filter((r) => r.side === 'L').map((r) => [r.measurementId, r]))
  return results.flatMap((right) => {
    const left = right.side === 'R' ? lefts.get(right.measurementId) : undefined
    if (!left) return []
    const difference =
      right.value === null || left.value === null
        ? null
        : round1(round1(right.value) - round1(left.value))
    return [{ measurementId: right.measurementId, right, left, difference }]
  })
}
