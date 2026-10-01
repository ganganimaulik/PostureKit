import { PAIRED_KEYPOINTS } from '@/core'

/** BlazePose pairs that aren't in PAIRED_KEYPOINTS: inner eyes, mouth and hands (L, R). */
const EXTRA_PAIRS: readonly [number, number][] = [
  [1, 4],
  [9, 10],
  [17, 18],
  [19, 20],
  [21, 22],
]

/** Every left/right pair of BlazePose indices, left first. */
export const ALL_PAIRS: readonly [number, number][] = [
  ...Object.values(PAIRED_KEYPOINTS).map((pair) => [pair.L, pair.R] as [number, number]),
  ...EXTRA_PAIRS,
]
