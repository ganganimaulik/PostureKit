// Angle primitives from docs/SPEC.md §8.0. All inputs are level-frame points (x right, y up) and
// all results are degrees. A zero-length input vector gives NaN; the engine reports it as a
// degenerate measurement instead of a misleading 0.

import type { Point } from '../types'
import { cross, dot, sub } from './vector'

export const toDegrees = (radians: number): number => (radians * 180) / Math.PI

const isZero = (v: Point): boolean => v.x === 0 && v.y === 0

/** atan2(y, x) in degrees; NaN when both are 0 (coincident points). */
export function atan2Deg(y: number, x: number): number {
  return x === 0 && y === 0 ? Number.NaN : toDegrees(Math.atan2(y, x))
}

/** atan2(u.x·w.y − u.y·w.x, u.x·w.x + u.y·w.y): positive is counter-clockwise from u to w. */
export function signedAngle(u: Point, w: Point): number {
  if (isZero(u) || isZero(w)) return Number.NaN
  return toDegrees(Math.atan2(cross(u, w), dot(u, w)))
}

/** Unsigned angle at vertex v between a − v and c − v, 0–180°. */
export function interior(a: Point, v: Point, c: Point): number {
  return Math.abs(signedAngle(sub(a, v), sub(c, v)))
}

/**
 * levelDiff(R, L) = atan2(L.y − R.y, |L.x − R.x|). Positive means the subject's left side is
 * higher (right side lower).
 */
export function levelDiff(r: Point, l: Point): number {
  const d = sub(l, r)
  if (isZero(d)) return Number.NaN
  return toDegrees(Math.atan2(d.y, Math.abs(d.x)))
}

/** Angle of from→to measured from the upward vertical: atan2(dx, dy). Positive leans right. */
export function angleFromVertical(from: Point, to: Point): number {
  const d = sub(to, from)
  if (isZero(d)) return Number.NaN
  return toDegrees(Math.atan2(d.x, d.y))
}
