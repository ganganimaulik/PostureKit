// Core domain types (docs/SPEC.md §3). Pure TypeScript: no React, DOM or storage imports
// (enforced by tsconfig.core.json and the oxlint override for src/core).

export const POSTURES = ['standing', 'squat', 'sitting'] as const
export type Posture = (typeof POSTURES)[number]
export const PROTOCOL_IDS = [...POSTURES, 'combined'] as const
export type Protocol = (typeof PROTOCOL_IDS)[number]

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
  // squat
  | 'squat_front'
  | 'squat_right'
  | 'squat_left'

/** The patient's side (never the image's). */
export type Side = 'R' | 'L'

export type Sex = 'male' | 'female' | 'other' | 'unspecified'

export interface Point {
  x: number
  y: number
}

export interface ImageSize {
  width: number
  height: number
}

export type LandmarkSource = 'ai' | 'estimated' | 'manual'

export interface Landmark extends Point {
  // x, y: px in the stored image, origin top-left, y down
  id: string
  source: LandmarkSource
  /** Set automatically on placement. Older drafts can contain false. */
  confirmed: boolean
  confidence?: number
}

export interface ViewCalibration {
  /** set by the vertical reference tool; default 0 */
  rollCorrectionDeg: number
  pxPerCm?: number
  /** side views only: 1 if the patient faces image-right, -1 if image-left */
  anteriorSign?: 1 | -1
  /** clinician drag offset of the plumb line, level-frame px (positive = image-right) */
  plumbOffsetPx?: number
}

/** One BlazePose keypoint, already converted to image px. */
export interface Keypoint extends Point {
  visibility: number
}

/** Pose model output for one person: 33 keypoints in image px. */
export interface RawPose {
  keypoints: Keypoint[]
  model: string
}
