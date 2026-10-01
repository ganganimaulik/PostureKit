import type { RangeSex } from '@/core'

/** Reference-range cells per measurement: all patients, or one sex (docs/SPEC.md §8.5). */
export const SEX_CELLS: readonly { sex: RangeSex; label: string }[] = [
  { sex: 'any', label: 'All patients' },
  { sex: 'male', label: 'Men' },
  { sex: 'female', label: 'Women' },
]
