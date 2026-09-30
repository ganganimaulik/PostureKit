// The level frame (docs/SPEC.md §8.0). Stored points are image px (origin top-left, y down).
// Every formula works on p' = rotateCCW((x − cx, cy − y), rollCorrectionDeg), where (cx, cy) is
// the image centre: x points image-right and y points up, corrected for camera roll.

import type { ImageSize, Point } from '../types'
import { rotateCCW } from './vector'
import { toDegrees } from './angles'

export interface LevelFrame {
  toLevel(p: Point): Point
  fromLevel(q: Point): Point
}

export function levelFrame(size: ImageSize, rollCorrectionDeg = 0): LevelFrame {
  const cx = size.width / 2
  const cy = size.height / 2
  return {
    toLevel: (p) => rotateCCW({ x: p.x - cx, y: cy - p.y }, rollCorrectionDeg),
    fromLevel: (q) => {
      const r = rotateCCW(q, -rollCorrectionDeg)
      return { x: cx + r.x, y: cy - r.y }
    },
  }
}

/**
 * Vertical reference tool: the clinician draws A→B (image px) along something truly vertical.
 * v = B − A in y-up coordinates, flipped to point up; rollCorrectionDeg = atan2(v.x, v.y).
 * Returns NaN when A and B coincide.
 */
export function rollFromVerticalReference(a: Point, b: Point): number {
  let vx = b.x - a.x
  let vy = a.y - b.y // image y points down
  if (vx === 0 && vy === 0) return Number.NaN
  if (vy < 0) {
    vx = -vx
    vy = -vy
  }
  return toDegrees(Math.atan2(vx, vy))
}
