import type { RawPose, ViewId } from '@/core'

export type { RawPose }

export interface LoadProgress {
  /** Downloading the model file, then starting the WASM runtime. */
  stage: 'model' | 'runtime'
  loaded?: number
  total?: number
}

export type PoseSource = ImageBitmap | HTMLCanvasElement

/** docs/SPEC.md §3. Keypoints come back in image px. */
export interface PoseEstimator {
  /** Recorded on each view as `poseModel`. */
  readonly model: string
  /** Diagnostics: what ran the last detection (MediaPipe's CPU or GPU delegate). */
  readonly backend?: string | null
  load(onProgress?: (progress: LoadProgress) => void): Promise<void>
  /** Largest person first. */
  detectImage(src: PoseSource, opts: { view: ViewId; movementMs?: number }): Promise<RawPose[]>
  dispose(): void
}
