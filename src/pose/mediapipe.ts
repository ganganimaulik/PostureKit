// MediaPipe PoseLandmarker, heavy model, IMAGE mode (docs/SPEC.md §7). The tasks-vision bundle
// is imported on first load, so it stays out of every chunk that doesn't run pose detection.
// The WASM runtime and model are self-hosted under versioned paths (scripts/fetch-models.mjs).

import type { PoseLandmarker } from '@mediapipe/tasks-vision'
import type { RawPose } from '@/core'
import { MODEL_PATH, WASM_BASE } from './assets'
import { toRawPoses } from './poses'
import type { LoadProgress, PoseEstimator, PoseSource } from './types'

export const MEDIAPIPE_MODEL = 'pose_landmarker_heavy-1'

/** Downloads the model ourselves so the UI can show progress. */
async function fetchModel(onProgress?: (progress: LoadProgress) => void): Promise<Uint8Array> {
  const response = await fetch(MODEL_PATH)
  if (!response.ok || !response.body) {
    throw new Error(`Could not download the pose model (HTTP ${response.status}).`)
  }
  const total = Number(response.headers.get('content-length')) || undefined
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let loaded = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    loaded += value.length
    onProgress?.({ stage: 'model', loaded, total })
  }
  const bytes = new Uint8Array(loaded)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes
}

/**
 * Delegates in the order tried. CPU comes first, unlike docs/SPEC.md §7: for single photos the
 * GPU delegate compiles its shaders during the first detection (6.3 s on an Apple M2 Pro), while
 * XNNPACK on the CPU takes 0.2 s for the first photo and 0.1 s after that (docs/DECISIONS.md).
 */
const DELEGATES = ['CPU', 'GPU'] as const

export class MediaPipePoseEstimator implements PoseEstimator {
  readonly model = MEDIAPIPE_MODEL
  /** The delegate in use once loaded. */
  delegate: (typeof DELEGATES)[number] | null = null
  private landmarker: PoseLandmarker | null = null
  private loading: Promise<void> | null = null

  load(onProgress?: (progress: LoadProgress) => void): Promise<void> {
    this.loading ??= this.start(onProgress).catch((error: unknown) => {
      this.loading = null
      throw error
    })
    return this.loading
  }

  private async start(onProgress?: (progress: LoadProgress) => void): Promise<void> {
    const [{ FilesetResolver, PoseLandmarker }, model] = await Promise.all([
      import('@mediapipe/tasks-vision'),
      fetchModel(onProgress),
    ])
    onProgress?.({ stage: 'runtime' })
    const vision = await FilesetResolver.forVisionTasks(WASM_BASE)
    let failure: unknown
    for (const delegate of DELEGATES) {
      try {
        this.landmarker = await PoseLandmarker.createFromOptions(vision, {
          // A fresh copy for each attempt: a failed one may have consumed the buffer.
          baseOptions: { modelAssetBuffer: model.slice(), delegate },
          runningMode: 'IMAGE',
          numPoses: 2,
        })
        this.delegate = delegate
        return
      } catch (error) {
        failure = error
      }
    }
    throw failure
  }

  async detectImage(src: PoseSource): Promise<RawPose[]> {
    await this.load()
    if (!this.landmarker) throw new Error('Pose model not loaded.')
    return toRawPoses(this.landmarker.detect(src).landmarks, src, this.model)
  }

  dispose(): void {
    this.landmarker?.close()
    this.landmarker = null
    this.loading = null
    this.delegate = null
  }
}
