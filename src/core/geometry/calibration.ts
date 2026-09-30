// Scale tool (docs/SPEC.md §8.0): pxPerCm per view. Both helpers return NaN for unusable input
// so the editor can reject it.

import type { Point } from '../types'
import type { LevelFrame } from './frame'
import { distance } from './vector'

/** Two points a known distance apart in the patient's plane (grid squares, a 50 cm stick, a ruler). */
export function pxPerCmFromTwoPoints(a: Point, b: Point, distanceCm: number): number {
  const px = distance(a, b)
  if (!(distanceCm > 0) || px === 0) return Number.NaN
  return px / distanceCm
}

/**
 * "Use patient height" (standing full-body views only): top of the head and the floor between
 * the heels, in image px. Uses the vertical separation in the level frame, so a floor point
 * clicked slightly to one side doesn't inflate the scale.
 */
export function pxPerCmFromHeight(
  topOfHead: Point,
  floor: Point,
  heightCm: number,
  frame: LevelFrame,
): number {
  const px = Math.abs(frame.toLevel(topOfHead).y - frame.toLevel(floor).y)
  if (!(heightCm > 0) || px === 0) return Number.NaN
  return px / heightCm
}
