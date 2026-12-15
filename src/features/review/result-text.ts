// How a measurement result reads in the editor panel, the review step and (later) reports.

import {
  PROTOCOLS,
  formatValue,
  getLandmarkDefinition,
  getView,
  measurementById,
  withUnit,
  type MeasurementDefinition,
  type MeasurementResult,
  type Side,
  type Protocol,
} from '@/core'

export const SIDE_WORD: Readonly<Record<Side, string>> = { R: 'right', L: 'left' }

/** "Q angle (right)"; side views hold one side, so `withSide: false` leaves it off there. */
export function resultName(result: MeasurementResult, withSide = true): string {
  const { label } = measurementById(result.measurementId)
  return result.side && withSide ? `${label} (${SIDE_WORD[result.side]})` : label
}

export function measurementLabel(def: MeasurementDefinition, protocol: Protocol) {
  return protocol === 'combined' ? `${PROTOCOLS[def.protocol].label} · ${def.label}` : def.label
}

/** "right side view" */
export const resultView = (result: MeasurementResult, protocol?: Protocol): string =>
  getView(result.view, protocol).phrase

/** "2.9° – right side lower (1.2 cm)", or why there is no value. */
export function resultValue(result: MeasurementResult): string {
  const def = measurementById(result.measurementId)
  if (result.value !== null) {
    const secondary = result.secondary
      ? ` (${withUnit(Math.abs(result.secondary.value).toFixed(1), result.secondary.unit)})`
      : ''
    return `${formatValue(def, result.value)}${secondary}`
  }
  switch (result.reason) {
    case 'needs-calibration':
      return 'Calibrate to measure'
    case 'missing-landmarks':
      return `Place ${result.missing
        .map((id) => getLandmarkDefinition(result.view, id)?.label ?? id)
        .join(' and ')} to measure`
    case 'missing-view':
      return 'No photo'
    case 'excluded':
      return 'View excluded'
    case 'degenerate':
      return "Can't measure: the points overlap"
    default:
      return 'Not measured'
  }
}
