// Rows for the review step (docs/SPEC.md §5.5 step 4) and the snapshot stored at finalize. A
// draft is rated live with today's ranges; a finalized assessment shows what was stored, even if
// the clinic's ranges have changed since.

import {
  computeResults,
  evaluateResults,
  measurementById,
  measurementsFor,
  REGIONS,
  resultKey,
  type EvaluatedResult,
  type MeasurementResult,
  type Protocol,
  type RangeValues,
  type ReferenceRange,
  type Sex,
  type Status,
  type ViewInput,
} from '@/core'
import type { AssessmentView, ResultSnapshot } from '@/data'

export interface ResultRow extends MeasurementResult {
  status: Status
  range: RangeValues | null
  /** The default range is a placeholder (not validated). */
  placeholder: boolean
}

/** Stored views as measurement inputs: excluded views are flagged, views without a photo left out. */
export function viewInputs(views: readonly AssessmentView[]): ViewInput[] {
  return views.flatMap((view): ViewInput[] => {
    const size = { width: view.width ?? 1, height: view.height ?? 1 }
    if (view.excludedReason) {
      return [
        { view: view.view, ...size, landmarks: [], calibration: view.calibration, excluded: true },
      ]
    }
    if (!view.imageId || !view.width || !view.height) return []
    return [{ view: view.view, ...size, landmarks: view.landmarks, calibration: view.calibration }]
  })
}

/** Results for included photos, rated for the patient. */
export function evaluate(
  protocol: Protocol,
  views: readonly AssessmentView[],
  patient: { sex: Sex; overrides: readonly ReferenceRange[] },
): EvaluatedResult[] {
  const results = computeResults(protocol, viewInputs(views)).filter(
    (row) => row.reason !== 'missing-view' && row.reason !== 'excluded',
  )
  return evaluateResults(results, patient)
}

export const liveRows = (results: readonly EvaluatedResult[]): ResultRow[] =>
  results.map((result) => ({
    ...result,
    range: result.range?.range ?? null,
    placeholder: result.range ? !result.range.validated : false,
  }))

/** Rows from a finalized assessment's stored results, in the protocol's order. */
export function snapshotRows(
  protocol: Protocol,
  snapshot: Readonly<Record<string, ResultSnapshot>>,
): ResultRow[] {
  return measurementsFor(protocol).flatMap((def) =>
    (def.sides ?? [null]).flatMap((side): ResultRow[] => {
      const key = resultKey(def.id, side)
      const stored = snapshot[key]
      if (!stored) return []
      const { sex: _sex, origin: _origin, ...range } = stored.range ?? {}
      return [
        {
          key,
          measurementId: def.id,
          side,
          view: def.source(side).view,
          value: stored.value,
          status: stored.status,
          range: stored.range ? range : null,
          placeholder: false,
          missing: [],
          ...(stored.secondary ? { secondary: stored.secondary } : {}),
        },
      ]
    }),
  )
}

/** What finalize stores for every result key: value, status and the range that was used. */
export function toSnapshot(results: readonly EvaluatedResult[]): Record<string, ResultSnapshot> {
  return Object.fromEntries(
    results.map((result): [string, ResultSnapshot] => {
      const range = result.range
        ? {
            normalMin: result.range.range.normalMin,
            normalMax: result.range.range.normalMax,
            borderlineMin: result.range.range.borderlineMin,
            borderlineMax: result.range.range.borderlineMax,
            sex: result.range.range.sex,
            origin: result.range.origin,
          }
        : null
      return [
        result.key,
        {
          value: result.value,
          status: result.status,
          range: range && dropUndefined(range),
          ...(result.secondary ? { secondary: result.secondary } : {}),
        },
      ]
    }),
  )
}

function dropUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T
}

/** Rows grouped by body region, head to foot; regions without rows are left out. */
export function byRegion(rows: readonly ResultRow[]) {
  return REGIONS.flatMap((region) => {
    const inRegion = rows.filter((row) => measurementById(row.measurementId).region === region.id)
    return inRegion.length > 0 ? [{ region, rows: inRegion }] : []
  })
}
