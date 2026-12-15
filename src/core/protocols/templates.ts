// Default landmark positions when no person is detected (docs/SPEC.md §7), scaled to the image.
// Manual-only landmarks have no template: they are never auto-placed.

import type { ImageSize, Point, ViewId } from '../types'
import { FEET_TEMPLATE, FIGURE, FIGURE_TEMPLATES, SITTING_TEMPLATE } from './constants'

type Offsets = Readonly<Record<string, readonly [number, number]>>

const SQUAT_FRONT: Offsets = {
  PAT_R: [0.31, 0.58],
  PAT_L: [0.69, 0.58],
  ANK_R: [0.29, 0.88],
  ANK_L: [0.71, 0.88],
}
const SQUAT_SIDE: Offsets = {
  HH: [0.52, 0.28],
  GT: [0.32, 0.6],
  LFE: [0.66, 0.56],
  LM: [0.53, 0.88],
}

function lookup(table: Offsets, id: string): readonly [number, number] | undefined {
  return Object.hasOwn(table, id) ? table[id] : undefined
}

function figurePoint(size: ImageSize, dx: number, dy: number, xSign: number): Point {
  const figureHeight = FIGURE.height * size.height
  return {
    x: size.width / 2 + dx * figureHeight * xSign,
    y: FIGURE.top * size.height + dy * figureHeight,
  }
}

/** Image-px template position for a landmark, or null if it has none (manual landmarks). */
export function templatePosition(
  view: ViewId,
  landmarkId: string,
  size: ImageSize,
  anteriorSign: 1 | -1,
): Point | null {
  switch (view) {
    case 'anterior':
    case 'posterior': {
      const offset = lookup(FIGURE_TEMPLATES[view], landmarkId)
      return offset ? figurePoint(size, offset[0], offset[1], 1) : null
    }
    case 'lateral_right':
    case 'lateral_left': {
      // +dx is anterior, so it follows the facing direction.
      const offset = lookup(FIGURE_TEMPLATES.lateral, landmarkId)
      return offset ? figurePoint(size, offset[0], offset[1], anteriorSign) : null
    }
    case 'posterior_feet': {
      // Ids are `${base}_R` / `${base}_L`.
      const side = landmarkId.endsWith('_R') ? 'R' : landmarkId.endsWith('_L') ? 'L' : null
      const heights: Readonly<Record<string, number>> = FEET_TEMPLATE.y
      const height = Object.hasOwn(heights, landmarkId.slice(0, -2))
        ? heights[landmarkId.slice(0, -2)]
        : undefined
      if (!side || height === undefined) return null
      return { x: FEET_TEMPLATE.legX[side] * size.width, y: height * size.height }
    }
    case 'squat_front':
    case 'squat_right':
    case 'squat_left':
    case 'sit_right':
    case 'sit_left': {
      const table =
        view === 'squat_front'
          ? SQUAT_FRONT
          : view === 'squat_right' || view === 'squat_left'
            ? SQUAT_SIDE
            : SITTING_TEMPLATE
      const offset = lookup(table, landmarkId)
      if (!offset) return null
      const fx = view === 'squat_front' || anteriorSign === 1 ? offset[0] : 1 - offset[0]
      return { x: fx * size.width, y: offset[1] * size.height }
    }
  }
}
