// Patient trends (docs/SPEC.md §5.4): one series per result key across the patient's finalized
// assessments, from the stored snapshots. Symmetric measurements are rated on their size, so
// they are plotted as sizes too.

import {
  MEASUREMENTS,
  resultKey,
  type RangeValues,
  type Side,
  type Status,
  type Unit,
} from '@/core'
import type { Assessment } from '@/data'

export interface TrendPoint {
  assessmentId: string
  /** YYYY-MM-DD */
  date: string
  /** As stored (signed). */
  value: number
  /** What is plotted: the size for symmetric measurements, the value otherwise. */
  plotted: number
  status: Status
}

export interface TrendSeries {
  key: string
  measurementId: string
  side: Side | null
  unit: Unit
  symmetric: boolean
  points: TrendPoint[]
  /** The normal range stored with the latest point. */
  range: RangeValues | null
}

/** Series with at least one value, head to foot; points oldest first. */
export function trendSeries(assessments: readonly Assessment[]): TrendSeries[] {
  const finalized = assessments
    .filter((a) => a.status === 'finalized' && a.results)
    .sort(
      (a, b) =>
        a.assessedAt.localeCompare(b.assessedAt) ||
        (a.finalizedAt ?? '').localeCompare(b.finalizedAt ?? ''),
    )
  return MEASUREMENTS.flatMap((def) =>
    (def.sides ?? [null]).flatMap((side): TrendSeries[] => {
      const key = resultKey(def.id, side)
      const points: TrendPoint[] = []
      let range: RangeValues | null = null
      for (const assessment of finalized) {
        const stored = assessment.results?.[key]
        if (!stored || stored.value === null) continue
        points.push({
          assessmentId: assessment.id,
          date: assessment.assessedAt,
          value: stored.value,
          plotted: def.symmetric ? Math.abs(stored.value) : stored.value,
          status: stored.status,
        })
        if (stored.range) {
          const { sex: _sex, origin: _origin, ...values } = stored.range
          range = values
        } else {
          range = null
        }
      }
      return points.length > 0
        ? [
            {
              key,
              measurementId: def.id,
              side,
              unit: def.unit,
              symmetric: def.symmetric,
              points,
              range,
            },
          ]
        : []
    }),
  )
}
