// Zoom and pan for the editor canvas: the stage scale (screen px per image px) and position.

import type { ImageSize, Point } from '@/core'

export interface Viewport {
  scale: number
  x: number
  y: number
}

/** Closest zoom: 8 screen px per image px. */
export const MAX_SCALE = 8

const FIT_PADDING = 12

/** The whole photo, centred, with a little room around it. */
export function fitViewport(container: ImageSize, image: ImageSize): Viewport {
  const scale = Math.max(
    0.01,
    Math.min(
      (container.width - 2 * FIT_PADDING) / image.width,
      (container.height - 2 * FIT_PADDING) / image.height,
    ),
  )
  return {
    scale,
    x: (container.width - image.width * scale) / 2,
    y: (container.height - image.height * scale) / 2,
  }
}

/** From half the fitted size up to MAX_SCALE. */
export function scaleLimits(container: ImageSize, image: ImageSize): { min: number; max: number } {
  const fit = fitViewport(container, image).scale
  return { min: fit / 2, max: Math.max(MAX_SCALE, fit) }
}

/** Zooms by `factor`, keeping the image point under the screen point `at` where it is. */
export function zoomAt(
  viewport: Viewport,
  factor: number,
  at: Point,
  limits: { min: number; max: number },
): Viewport {
  const scale = Math.min(limits.max, Math.max(limits.min, viewport.scale * factor))
  const k = scale / viewport.scale
  return { scale, x: at.x - (at.x - viewport.x) * k, y: at.y - (at.y - viewport.y) * k }
}

/** Centres an image point at the given scale. */
export function centreOn(container: ImageSize, point: Point, scale: number): Viewport {
  return {
    scale,
    x: container.width / 2 - point.x * scale,
    y: container.height / 2 - point.y * scale,
  }
}

export const toImage = (viewport: Viewport, screen: Point): Point => ({
  x: (screen.x - viewport.x) / viewport.scale,
  y: (screen.y - viewport.y) / viewport.scale,
})

export const toScreen = (viewport: Viewport, image: Point): Point => ({
  x: viewport.x + image.x * viewport.scale,
  y: viewport.y + image.y * viewport.scale,
})
