/** App-wide constants and feature flags. No React or storage imports, so any layer can use it. */

export const APP_NAME = 'PostureKit'

/**
 * Stored with every finalized result snapshot. Bump it whenever a measurement formula,
 * estimator constant or evaluation rule changes (docs/SPEC.md §8.0).
 */
export const ALGORITHM_VERSION = 'posture-2026.12'

export type PoseEstimatorKind = 'mediapipe' | 'fake'

export const FEATURES: { readonly poseEstimator: PoseEstimatorKind } = {
  /** `VITE_POSE_ESTIMATOR=fake` (unit and e2e tests) returns fixture keypoints instead of MediaPipe. */
  poseEstimator: import.meta.env.VITE_POSE_ESTIMATOR === 'fake' ? 'fake' : 'mediapipe',
}
