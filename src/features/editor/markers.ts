import type { Landmark } from '@/core'

/** Marker colours and shapes (docs/SPEC.md §9): status is shown by shape as well as colour. */
export const MARKER = {
  ai: { color: '#2563eb', label: 'AI', shape: 'circle' },
  estimated: { color: '#d97706', label: 'Estimated', shape: 'diamond' },
  confirmed: { color: '#16a34a', label: 'Placed by hand', shape: 'ring' },
} as const

export type MarkerKind = keyof typeof MARKER

export const markerKind = (landmark: Landmark): MarkerKind =>
  landmark.source === 'manual' ? 'confirmed' : landmark.source
