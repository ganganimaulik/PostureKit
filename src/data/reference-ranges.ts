import { db } from './db'
import type { StoredReferenceRange } from './types'

/** The clinic's reference-range overrides (docs/SPEC.md §8.5); editing them arrives in M5. */
export const referenceRangesRepo = {
  list: (): Promise<StoredReferenceRange[]> => db.referenceRanges.toArray(),
}
