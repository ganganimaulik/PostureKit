// The editor's plumb line (docs/SPEC.md §8.2, §9): vertical in the level frame through the
// midpoint of the view's plumb landmarks (ankles, heels or the lateral malleolus), moved
// sideways by the clinician's `plumbOffsetPx`.

import { levelFrame } from '../geometry/frame'
import type { GuideLine } from '../geometry/grid'
import type { ImageSize, Landmark, Point, ViewCalibration, ViewId } from '../types'
import { getView } from './views'

/** Level-frame x of the plumb line before the offset, or null if the view has none or its landmarks aren't placed. */
export function plumbBaseX(
  view: ViewId,
  landmarks: readonly Landmark[],
  size: ImageSize,
  rollCorrectionDeg: number,
): number | null {
  const ids = getView(view).plumb
  if (!ids || ids.length === 0) return null
  const frame = levelFrame(size, rollCorrectionDeg)
  const xs: number[] = []
  for (const id of ids) {
    const landmark = landmarks.find((l) => l.id === id)
    if (!landmark) return null
    xs.push(frame.toLevel(landmark).x)
  }
  return xs.reduce((sum, x) => sum + x, 0) / xs.length
}

/** The plumb line as an image-px segment across the whole image, or null. */
export function plumbLine(
  view: ViewId,
  landmarks: readonly Landmark[],
  size: ImageSize,
  calibration: ViewCalibration,
): GuideLine | null {
  const base = plumbBaseX(view, landmarks, size, calibration.rollCorrectionDeg)
  if (base === null) return null
  const frame = levelFrame(size, calibration.rollCorrectionDeg)
  const x = base + (calibration.plumbOffsetPx ?? 0)
  const reach = Math.hypot(size.width, size.height)
  return { from: frame.fromLevel({ x, y: -reach }), to: frame.fromLevel({ x, y: reach }) }
}

/** The `plumbOffsetPx` that moves the plumb line through an image point. */
export function plumbOffsetThrough(
  view: ViewId,
  landmarks: readonly Landmark[],
  size: ImageSize,
  rollCorrectionDeg: number,
  through: Point,
): number | null {
  const base = plumbBaseX(view, landmarks, size, rollCorrectionDeg)
  if (base === null) return null
  return levelFrame(size, rollCorrectionDeg).toLevel(through).x - base
}
