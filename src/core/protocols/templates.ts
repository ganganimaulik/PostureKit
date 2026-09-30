// Default landmark positions when no person is detected (docs/SPEC.md §7), scaled to the image.
// Manual-only landmarks have no template: they are never auto-placed.

import type { ImageSize, Point, ViewId } from '../types'
import { FEET_TEMPLATE, FIGURE, FIGURE_TEMPLATES, SITTING_TEMPLATE } from './constants'

type Offsets = Readonly<Record<string, readonly [number, number]>>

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
    case 'sit_right':
    case 'sit_left': {
      const offset = lookup(SITTING_TEMPLATE, landmarkId)
      if (!offset) return null
      const fx = anteriorSign === 1 ? offset[0] : 1 - offset[0]
      return { x: fx * size.width, y: offset[1] * size.height }
    }
  }
}
