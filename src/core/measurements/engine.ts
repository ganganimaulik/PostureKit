// Computes measurement results from the landmarks and calibration of each view. Values are raw
// (unrounded); formatting and rating round to 1 decimal.

import { levelFrame } from '../geometry/frame'
import { defaultAnteriorSign } from '../protocols/views'
import type { Landmark, Point, Protocol, Side, ViewCalibration, ViewId } from '../types'
import { measurementsFor, resultKey } from './registry'
import type { ComputeContext, MeasurementDefinition, MeasurementResult } from './types'

export interface ViewInput {
  view: ViewId
  width: number
  height: number
  landmarks: readonly Landmark[]
  calibration: ViewCalibration
  /** Excluded by the clinician; its measurements are skipped. */
  excluded?: boolean
}

export function computeMeasurement(
  def: MeasurementDefinition,
  side: Side | null,
  input: ViewInput | undefined,
): MeasurementResult {
  const source = def.source(side)
  const base = { key: resultKey(def.id, side), measurementId: def.id, side, view: source.view }
  if (!input) return { ...base, value: null, reason: 'missing-view', missing: [] }
  if (input.excluded) return { ...base, value: null, reason: 'excluded', missing: [] }

  const { calibration } = input
  const frame = levelFrame(input, calibration.rollCorrectionDeg)
  const byId = new Map(input.landmarks.map((l) => [l.id, l]))
  const points: Record<string, Point> = {}
  const missing: string[] = []
  for (const [role, id] of Object.entries(source.landmarks)) {
    const landmark = byId.get(id)
    if (landmark) points[role] = frame.toLevel(landmark)
    else if (!missing.includes(id)) missing.push(id)
  }
  if (missing.length > 0) return { ...base, value: null, reason: 'missing-landmarks', missing }

  const pxPerCm =
    calibration.pxPerCm !== undefined && calibration.pxPerCm > 0 ? calibration.pxPerCm : undefined
  if (def.needsCalibration && pxPerCm === undefined) {
    return { ...base, value: null, reason: 'needs-calibration', missing: [] }
  }

  const ctx: ComputeContext = {
    side,
    anteriorSign: calibration.anteriorSign ?? defaultAnteriorSign(input.view),
    pxPerCm,
    plumbOffsetPx: calibration.plumbOffsetPx ?? 0,
  }
  const value = def.compute(points, ctx)
  if (value === null || !Number.isFinite(value)) {
    return { ...base, value: null, reason: 'degenerate', missing: [] }
  }
  const secondary = def.secondary?.(points, ctx)
  return secondary && Number.isFinite(secondary.value)
    ? { ...base, value, secondary, missing: [] }
    : { ...base, value, missing: [] }
}

/** Every result key of a protocol, in head-to-foot order (R before L). */
export function computeResults(
  protocol: Protocol,
  views: readonly ViewInput[],
): MeasurementResult[] {
  const byView = new Map(views.map((v) => [v.view, v]))
  return measurementsFor(protocol).flatMap((def) =>
    (def.sides ?? [null]).map((side) =>
      computeMeasurement(def, side, byView.get(def.source(side).view)),
    ),
  )
}
