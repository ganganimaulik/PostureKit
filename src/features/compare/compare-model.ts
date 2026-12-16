// Comparing two finalized assessments of one patient (docs/SPEC.md §5.6): A is the earlier,
// B the later. Change and improved / worse / unchanged follow SPEC §8.5.

import {
  sameProtocol,
  compareValues,
  formatValue,
  getView,
  measurementById,
  round1,
  type Change,
} from '@/core'
import type { Assessment } from '@/data'
import { resultName } from '@/features/review/result-text'
import { snapshotRows } from '@/features/review/results'
import { signed } from '@/features/reports/report-model'

export const CHANGE_LABEL: Readonly<Record<Change, string>> = {
  improved: 'Improved',
  worse: 'Worse',
  unchanged: 'Unchanged',
}

export interface CompareRow {
  key: string
  name: string
  view: string
  before: string
  after: string
  /** B − A; for symmetric measurements the change in size. */
  change: string
  result: Change | null
}

/** Earlier first. */
export function orderPair(a: Assessment, b: Assessment): [Assessment, Assessment] {
  const key = (x: Assessment) => `${x.assessedAt} ${x.finalizedAt ?? ''}`
  return key(a) <= key(b) ? [a, b] : [b, a]
}

export function compareRows(before: Assessment, after: Assessment): CompareRow[] {
  if (!sameProtocol(before, after)) throw new Error('Only assessments of one protocol compare.')
  const rows = snapshotRows(after.protocol, { ...before.results, ...after.results })
  return rows.flatMap((row): CompareRow[] => {
    const rowA = before.results?.[row.key]
    const rowB = after.results?.[row.key]
    const valueA = rowA?.value ?? null
    const valueB = rowB?.value ?? null
    if (valueA === null && valueB === null) return []
    const def = measurementById(row.measurementId)
    const text = (value: number | null) => (value === null ? '—' : formatValue(def, value))
    const size = (value: number) => (def.symmetric ? Math.abs(round1(value)) : round1(value))
    return [
      {
        key: row.key,
        name: resultName(row),
        view: getView(row.view, after.protocol).phrase,
        before: text(valueA),
        after: text(valueB),
        change:
          valueA === null || valueB === null
            ? '—'
            : signed(round1(size(valueB) - size(valueA)), def.unit),
        result: compareValues(def, valueA, valueB, rowB?.range ?? rowA?.range ?? null),
      },
    ]
  })
}
