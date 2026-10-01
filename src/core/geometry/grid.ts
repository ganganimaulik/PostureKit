// Editor guides in the level frame (docs/SPEC.md §9): the grid and the horizontal and vertical
// references. Lines are image-px segments long enough to cross the whole image at any roll; the
// renderer clips them to the photo.

import type { ImageSize, Point } from '../types'
import { levelFrame } from './frame'

export interface GuideLine {
  from: Point
  to: Point
}

/** Every 10 cm when the view is calibrated, otherwise every 5 % of the image height. */
export function gridSpacingPx(size: ImageSize, pxPerCm?: number): number {
  return pxPerCm !== undefined && pxPerCm > 0 ? 10 * pxPerCm : 0.05 * size.height
}

/** Grid lines through the image centre at multiples of `spacing`, along the level axes. */
export function levelGrid(
  size: ImageSize,
  rollCorrectionDeg: number,
  spacing: number,
): { vertical: GuideLine[]; horizontal: GuideLine[] } {
  const frame = levelFrame(size, rollCorrectionDeg)
  const reach = Math.hypot(size.width, size.height) / 2
  const count = spacing > 0 ? Math.ceil(reach / spacing) : 0
  const vertical: GuideLine[] = []
  const horizontal: GuideLine[] = []
  for (let k = -count; k <= count; k++) {
    const offset = k * spacing
    vertical.push({
      from: frame.fromLevel({ x: offset, y: -reach }),
      to: frame.fromLevel({ x: offset, y: reach }),
    })
    horizontal.push({
      from: frame.fromLevel({ x: -reach, y: offset }),
      to: frame.fromLevel({ x: reach, y: offset }),
    })
  }
  return { vertical, horizontal }
}

/** The level horizontal and vertical through an image point. */
export function levelCross(
  size: ImageSize,
  rollCorrectionDeg: number,
  through: Point,
): { horizontal: GuideLine; vertical: GuideLine } {
  const frame = levelFrame(size, rollCorrectionDeg)
  const reach = Math.hypot(size.width, size.height)
  const p = frame.toLevel(through)
  return {
    horizontal: {
      from: frame.fromLevel({ x: p.x - reach, y: p.y }),
      to: frame.fromLevel({ x: p.x + reach, y: p.y }),
    },
    vertical: {
      from: frame.fromLevel({ x: p.x, y: p.y - reach }),
      to: frame.fromLevel({ x: p.x, y: p.y + reach }),
    },
  }
}
