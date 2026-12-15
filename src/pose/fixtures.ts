// Synthetic keypoints for the fake estimator (unit and e2e tests). Normalised [x, y] (0–1) for
// a plausible figure in each view; the fake scales them to the image. posterior_feet has none,
// which exercises the "no person found" path.

import { PAIRED_KEYPOINTS, type PairedKeypoint, type ViewId } from '@/core'
import { ALL_PAIRS } from './pairs'

type XY = readonly [number, number]

/** Front view, subject facing the camera: the subject's left (odd indices) is image-right. */
const FRONT: Readonly<Record<number, XY>> = {
  0: [0.5, 0.135],
  1: [0.51, 0.125],
  2: [0.517, 0.125],
  3: [0.524, 0.125],
  4: [0.49, 0.125],
  5: [0.483, 0.125],
  6: [0.476, 0.125],
  7: [0.535, 0.135],
  8: [0.465, 0.135],
  9: [0.507, 0.155],
  10: [0.493, 0.155],
  11: [0.585, 0.22],
  12: [0.415, 0.222],
  13: [0.6, 0.36],
  14: [0.4, 0.36],
  15: [0.605, 0.49],
  16: [0.395, 0.49],
  17: [0.607, 0.51],
  18: [0.393, 0.51],
  19: [0.604, 0.515],
  20: [0.396, 0.515],
  21: [0.6, 0.505],
  22: [0.4, 0.505],
  23: [0.552, 0.5],
  24: [0.448, 0.5],
  25: [0.548, 0.7],
  26: [0.452, 0.7],
  27: [0.545, 0.88],
  28: [0.455, 0.88],
  29: [0.543, 0.895],
  30: [0.457, 0.895],
  31: [0.552, 0.915],
  32: [0.448, 0.915],
}

/** Standing side view, facing image-right, right side nearest the camera. */
const SIDE: Readonly<Record<PairedKeypoint | 'nose' | 'mouth' | 'hand', XY>> = {
  nose: [0.555, 0.14],
  eye: [0.54, 0.13],
  eyeOuter: [0.533, 0.13],
  ear: [0.5, 0.14],
  mouth: [0.55, 0.165],
  shoulder: [0.49, 0.24],
  elbow: [0.492, 0.37],
  wrist: [0.505, 0.49],
  hand: [0.51, 0.51],
  hip: [0.485, 0.5],
  knee: [0.505, 0.7],
  ankle: [0.48, 0.88],
  heel: [0.46, 0.9],
  footIndex: [0.545, 0.915],
}

/** Sitting side view, facing image-right, right side nearest the camera. */
const SITTING: Readonly<Record<PairedKeypoint | 'nose' | 'mouth' | 'hand', XY>> = {
  nose: [0.47, 0.2],
  eye: [0.46, 0.19],
  eyeOuter: [0.455, 0.19],
  ear: [0.42, 0.2],
  mouth: [0.465, 0.22],
  shoulder: [0.4, 0.31],
  elbow: [0.42, 0.48],
  wrist: [0.56, 0.47],
  hand: [0.58, 0.47],
  hip: [0.4, 0.62],
  knee: [0.62, 0.62],
  ankle: [0.62, 0.86],
  heel: [0.6, 0.88],
  footIndex: [0.67, 0.88],
}

const SQUAT: typeof SIDE = {
  ...SIDE,
  shoulder: [0.52, 0.28],
  elbow: [0.68, 0.28],
  wrist: [0.82, 0.28],
  hand: [0.85, 0.28],
  hip: [0.32, 0.6],
  knee: [0.66, 0.56],
  ankle: [0.53, 0.88],
  heel: [0.49, 0.9],
  footIndex: [0.65, 0.915],
}

type Keypoint3 = readonly [number, number, number]

function front(): Keypoint3[] {
  return Array.from({ length: 33 }, (_, i) => {
    const [x, y] = FRONT[i] ?? [0.5, 0.5]
    return [x, y, 0.95] as const
  })
}

const mirror = (points: Keypoint3[]): Keypoint3[] => points.map(([x, y, v]) => [1 - x, y, v])

/** Swaps every left/right pair of labels, as for a figure seen from the other side. */
function swapSides(points: Keypoint3[]): Keypoint3[] {
  const swapped = [...points]
  for (const [l, r] of ALL_PAIRS) {
    const left = points[l]
    const right = points[r]
    if (left && right) {
      swapped[l] = right
      swapped[r] = left
    }
  }
  return swapped
}

/** A side figure facing image-right with its right side near: far-side points are fainter. */
function side(figure: typeof SIDE): Keypoint3[] {
  const named: Record<number, XY> = { 0: figure.nose, 9: figure.mouth, 10: figure.mouth }
  for (const index of [17, 18, 19, 20, 21, 22]) named[index] = figure.hand
  named[1] = figure.eye
  named[4] = figure.eye
  return Array.from({ length: 33 }, (_, i) => {
    const pair = Object.entries(PAIRED_KEYPOINTS).find(([, p]) => p.L === i || p.R === i)
    const [x, y] = pair ? figure[pair[0] as PairedKeypoint] : (named[i] ?? [0.5, 0.5])
    const far = i >= 7 && i % 2 === 1 // odd = left = the far side here
    // The far side sits a little behind (toward image-left) and is less visible.
    return [far ? x - 0.008 : x, y, far ? 0.35 : 0.95] as const
  })
}

export const FAKE_POSES: Readonly<Partial<Record<ViewId, readonly Keypoint3[]>>> = {
  anterior: front(),
  // From behind, the subject's left is on the image's left.
  posterior: mirror(front()),
  lateral_right: side(SIDE),
  // Facing image-left with the left side near: mirror, then relabel the sides.
  lateral_left: swapSides(mirror(side(SIDE))),
  squat_front: front().map(([x, y, v], i) => {
    if (i === 25 || i === 26) return [i === 25 ? 0.69 : 0.31, 0.58, v]
    if (i === 27 || i === 28) return [i === 27 ? 0.71 : 0.29, 0.88, v]
    return [x, y, v]
  }),
  squat_right: side(SQUAT),
  squat_left: swapSides(mirror(side(SQUAT))),
  sit_right: side(SITTING),
  sit_left: swapSides(mirror(side(SITTING))),
}
