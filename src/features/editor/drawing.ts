// Sizes and colours for drawing on the photo. Sizes are screen px: the canvas divides them by
// the zoom so points, lines and labels look the same at any zoom (docs/SPEC.md §9, §12).

import type { Status } from '@/core'

export const SIZE = {
  point: 7,
  /** Half of the 44 px touch target. */
  hit: 22,
  selection: 13,
  line: 2,
  outline: 4,
  arc: 30,
  label: 12,
  pointLabel: 11,
  dash: [7, 5],
} as const

export const COLOUR = {
  line: '#ffffff',
  outline: 'rgba(15, 23, 42, 0.65)',
  selection: '#facc15',
  highlight: '#facc15',
  guide: 'rgba(255, 255, 255, 0.45)',
  reference: '#22d3ee',
  plumb: '#e879f9',
  tool: '#facc15',
} as const

/** Label backgrounds by status; the panel says the status in words too. */
export const STATUS_COLOUR: Readonly<Record<Status, string>> = {
  normal: '#15803d',
  borderline: '#b45309',
  abnormal: '#b91c1c',
  unrated: '#334155',
}

/** Rough width of a short label (digits, °, cm) at a font size, for its background. */
export const labelWidth = (text: string, fontSize: number): number => text.length * fontSize * 0.62
