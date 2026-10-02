/// <reference types="vite-plugin-pwa/vanillajs" />

interface ImportMetaEnv {
  /** `fake` swaps MediaPipe for fixture keypoints (unit and e2e tests). Defaults to MediaPipe. */
  readonly VITE_POSE_ESTIMATOR?: 'mediapipe' | 'fake'
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
