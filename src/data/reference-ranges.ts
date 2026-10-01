import type { RangeSex } from '@/core'
import { db } from './db'
import { guardStorage } from './errors'
import type { StoredReferenceRange } from './types'

/** The clinic's reference ranges (docs/SPEC.md §8.5): each replaces the default for its cell. */
export const referenceRangesRepo = {
  list: (): Promise<StoredReferenceRange[]> => db.referenceRanges.toArray(),

  /** Sets the clinic's range for one measurement and sex. */
  async set(range: StoredReferenceRange): Promise<void> {
    await guardStorage(() => db.referenceRanges.put(range))
  },

  /** Back to the default (or to no range, for clinic-defined measurements). */
  async reset(measurementId: string, sex: RangeSex): Promise<void> {
    await db.referenceRanges.delete([measurementId, sex])
  },
}
