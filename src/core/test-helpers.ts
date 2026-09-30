// Test-only helpers for src/core (excluded from coverage). Pure TypeScript like the rest of core.

import type { ViewInput } from './measurements/engine'
import type { Keypoint, Landmark, ViewCalibration, ViewId } from './types'

/** The image size used by the golden tests (docs/SPEC.md §8.6). */
export const GOLDEN_SIZE = { width: 1000, height: 2000 } as const

export const landmark = (id: string, x: number, y: number): Landmark => ({
  id,
  x,
  y,
  source: 'manual',
  confirmed: true,
})

/** A view with manual, confirmed landmarks at the given image positions. */
export function viewInput(
  view: ViewId,
  points: Readonly<Record<string, readonly [number, number]>>,
  calibration: Partial<ViewCalibration> = {},
  size: { width: number; height: number } = GOLDEN_SIZE,
): ViewInput {
  return {
    view,
    ...size,
    landmarks: Object.entries(points).map(([id, [x, y]]) => landmark(id, x, y)),
    calibration: { rollCorrectionDeg: 0, ...calibration },
  }
}

/** 33 keypoints, all at (0, 0) with visibility 0 unless given: index → [x, y, visibility = 1]. */
export function keypoints(
  given: Readonly<Record<number, readonly [number, number, number?]>>,
): Keypoint[] {
  return Array.from({ length: 33 }, (_, i) => {
    const k = given[i]
    return k ? { x: k[0], y: k[1], visibility: k[2] ?? 1 } : { x: 0, y: 0, visibility: 0 }
  })
}

/** Deterministic PRNG (mulberry32) so property tests are reproducible. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
