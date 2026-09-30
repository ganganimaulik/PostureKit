// BlazePose keypoint indices (docs/SPEC.md §7). MediaPipe's left/right is the subject's
// anatomical side. From 7 upward, odd is left and even is right.

import type { Side } from '../types'

export const KEYPOINT_COUNT = 33

export const NOSE = 0

/** Paired keypoints by the subject's side. */
export const PAIRED_KEYPOINTS = {
  eye: { L: 2, R: 5 },
  eyeOuter: { L: 3, R: 6 },
  ear: { L: 7, R: 8 },
  shoulder: { L: 11, R: 12 },
  elbow: { L: 13, R: 14 },
  wrist: { L: 15, R: 16 },
  hip: { L: 23, R: 24 },
  knee: { L: 25, R: 26 },
  ankle: { L: 27, R: 28 },
  heel: { L: 29, R: 30 },
  footIndex: { L: 31, R: 32 },
} as const satisfies Record<string, Record<Side, number>>

export type PairedKeypoint = keyof typeof PAIRED_KEYPOINTS

export const keypointIndex = (name: PairedKeypoint, side: Side): number =>
  PAIRED_KEYPOINTS[name][side]

export const otherSide = (side: Side): Side => (side === 'R' ? 'L' : 'R')
