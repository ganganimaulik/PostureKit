import type { Point } from '@/core'

/**
 * What a tap on the photo does. `select` is normal editing; the others are the editor's tools
 * (docs/SPEC.md §9): scale, vertical reference, placing a landmark, guided placement.
 */
export type Tool =
  | { kind: 'select' }
  | { kind: 'scale'; method: 'points' | 'height'; points: Point[] }
  | { kind: 'vertical'; points: Point[] }
  | { kind: 'place'; id: string }
  | { kind: 'guided'; steps: readonly string[]; index: number }

export const SELECT: Tool = { kind: 'select' }

/** Taps a tool needs before it can be applied. */
export const TOOL_POINTS = { scale: 2, vertical: 2 } as const

export interface OverlaySettings {
  grid: boolean
  plumb: boolean
  measurements: boolean
  references: boolean
  labels: boolean
}

export const DEFAULT_OVERLAYS: OverlaySettings = {
  grid: false,
  plumb: true,
  measurements: true,
  references: false,
  labels: true,
}
