// Display formatting (docs/SPEC.md §8.0): degrees and cm to 1 decimal; side words are the
// patient's. Everything that shows or rates a value uses round1, so the status and the
// displayed number always agree.

import type { MeasurementDefinition, RangeValues, Unit } from './types'

type AnyDefinition = Pick<MeasurementDefinition, 'unit' | 'direction' | 'symmetric'>

/** Rounds to 1 decimal. Never returns -0. */
export function round1(value: number): number {
  const rounded = Math.round(value * 10) / 10
  return rounded === 0 ? 0 : rounded
}

const UNIT_SUFFIX: Readonly<Record<Unit, string>> = { deg: '°', cm: ' cm' }

export const withUnit = (text: string, unit: Unit): string => `${text}${UNIT_SUFFIX[unit]}`

/** Direction words for a value, decided on the rounded value; null if none apply. */
export function directionOf(def: AnyDefinition, value: number): string | null {
  if (!def.direction) return null
  const rounded = round1(value)
  if (rounded > 0) return def.direction.positive
  if (rounded < 0) return def.direction.negative
  return def.direction.zero ?? null
}

/** Magnitude for measurements with direction words, the signed value otherwise: "2.9°". */
export function formatMagnitude(def: AnyDefinition, value: number): string {
  const rounded = round1(value)
  return withUnit((def.direction ? Math.abs(rounded) : rounded).toFixed(1), def.unit)
}

/** Table and panel display: "2.9° – right side lower", "51.3°". */
export function formatValue(def: AnyDefinition, value: number): string {
  const direction = directionOf(def, value)
  const magnitude = formatMagnitude(def, value)
  return direction ? `${magnitude} – ${direction}` : magnitude
}

/** Range bounds drop a trailing ".0": 50, 2.5. */
const bound = (value: number): string => {
  const rounded = round1(value)
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

/**
 * The normal range as text: "≥ 50°", "12–15°", "≤ 2°", "3–9° eversion",
 * "5° flexion to 5° hyperextension". Null when the range has no normal bounds.
 */
export function formatRange(def: AnyDefinition, range: RangeValues | null): string | null {
  if (!range) return null
  const { normalMin: lo, normalMax: hi } = range
  const unit = UNIT_SUFFIX[def.unit]
  if (lo === undefined) return hi === undefined ? null : `≤ ${bound(hi)}${unit}`
  if (hi === undefined) return `≥ ${bound(lo)}${unit}`

  // Symmetric ranges are magnitudes, so no direction words.
  const direction = def.symmetric ? undefined : def.direction
  if (!direction)
    return lo < 0 ? `${bound(lo)} to ${bound(hi)}${unit}` : `${bound(lo)}–${bound(hi)}${unit}`
  if (lo >= 0) return `${bound(lo)}–${bound(hi)}${unit} ${direction.positive}`
  if (hi <= 0) return `${bound(-hi)}–${bound(-lo)}${unit} ${direction.negative}`
  return `${bound(-lo)}${unit} ${direction.negative} to ${bound(hi)}${unit} ${direction.positive}`
}
