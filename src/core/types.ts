// Core domain types from docs/SPEC.md §3. Pure TypeScript: no React, DOM or storage imports
// (enforced by tsconfig.core.json and the oxlint override for src/core).

export type Protocol = 'standing' | 'sitting'

export type ViewId =
  // standing
  | 'anterior'
  | 'posterior'
  | 'lateral_right' // the patient's RIGHT side faces the camera
  | 'lateral_left'
  | 'posterior_feet' // optional close-up of both lower legs and heels from behind
  // sitting
  | 'sit_right' // the patient's RIGHT side faces the camera
  | 'sit_left'

export type LandmarkSource = 'ai' | 'estimated' | 'manual'

export interface Landmark {
  id: string
  /** px in the stored image, origin top-left */
  x: number
  /** px in the stored image, y points down */
  y: number
  source: LandmarkSource
  confirmed: boolean
  confidence?: number
}

export interface ViewCalibration {
  /** set by the vertical reference tool; default 0 */
  rollCorrectionDeg: number
  pxPerCm?: number
  /** side views only: 1 if the patient faces image-right, -1 if image-left */
  anteriorSign?: 1 | -1
  /** clinician drag offset of the plumb line */
  plumbOffsetPx?: number
}
