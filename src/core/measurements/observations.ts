// Observation generator (docs/SPEC.md §8.5): one sentence per borderline or abnormal result,
// head to foot. The clinician edits the text before finalizing.

import type { Protocol } from '../types'
import { getView } from '../protocols/views'
import type { EvaluatedResult } from './evaluation'
import { directionOf, formatMagnitude, formatRange, formatValue, round1, withUnit } from './format'
import { measurementById, measurementOrder } from './registry'

/** "7.2° hyperextension", "19.2°" */
function valueText(def: Parameters<typeof formatValue>[0], value: number): string {
  const direction = directionOf(def, value)
  const magnitude = formatMagnitude(def, value)
  return direction ? `${magnitude} ${direction}` : magnitude
}

export function observationFor(result: EvaluatedResult, protocol?: Protocol): string | null {
  if (result.value === null || (result.status !== 'borderline' && result.status !== 'abnormal')) {
    return null
  }
  const { value } = result
  const def = measurementById(result.measurementId)
  const view = getView(result.view, protocol).phrase
  const reference = formatRange(def, result.range?.range ?? null)
  const referenceText = reference ? ` (reference ${reference})` : ''
  const style = def.observation

  switch (style.kind) {
    case 'level': {
      const direction = directionOf(def, value)
      if (round1(value) === 0 || !direction) break
      // "Shoulders (front view): right side lower by 2.9°." (+ height in cm when calibrated)
      const cm = result.secondary
        ? ` (${withUnit(Math.abs(round1(result.secondary.value)).toFixed(1), 'cm')})`
        : ''
      return `${style.subject} (${view}): ${direction} by ${formatMagnitude(def, value)}${cm}.`
    }
    case 'cva': {
      // "Forward head posture (right side view): CVA 42.3° (reference ≥ 50°)."
      const min = result.range?.range.normalMin
      if (min !== undefined && round1(value) < min) {
        return `Forward head posture (${view}): ${style.subject} ${formatMagnitude(def, value)}${referenceText}.`
      }
      return `${style.subject} (${view}): ${formatMagnitude(def, value)}${referenceText}.`
    }
    case 'value': {
      const subject =
        typeof style.subject === 'string' ? style.subject : style.subject[result.side ?? 'R']
      return `${subject} (${view}): ${valueText(def, value)}${referenceText}.`
    }
  }
  // A level measurement flagged at 0.0° (only possible with an unusual clinic range).
  return `${def.label} (${view}): ${formatValue(def, value)}${referenceText}.`
}

/** Sentences for every borderline or abnormal result, head to foot (R before L). */
export function generateObservations(
  results: readonly EvaluatedResult[],
  protocol?: Protocol,
): string[] {
  return [...results]
    .sort(
      (a, b) =>
        measurementOrder(a.measurementId) - measurementOrder(b.measurementId) ||
        (a.side === 'L' ? 1 : 0) - (b.side === 'L' ? 1 : 0),
    )
    .map((result) => observationFor(result, protocol))
    .filter((sentence): sentence is string => sentence !== null)
}
