// MediaPipe PoseLandmarker, heavy model, IMAGE mode (docs/SPEC.md §7). The tasks-vision bundle
// is imported on first load, so it stays out of every chunk that doesn't run pose detection.
// The WASM runtime and model are self-hosted under versioned paths (scripts/fetch-models.mjs).

import type { PoseLandmarker } from '@mediapipe/tasks-vision'
import type { RawPose } from '@/core'
import { MODEL_PATH, WASM_BASE } from './assets'
import {
  browserStorage,
  chooseDelegate,
  emptyProfile,
  loadProfile,
  recordDetection,
  recordFailure,
  saveProfile,
  type Delegate,
  type DelegateProfile,
  type DelegateState,
  type ProfileStorage,
} from './delegates'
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

export interface MediaPipeOptions {
  /** Where measured delegate times are kept (localStorage by default). */
  storage?: ProfileStorage | null
  now?: () => number
}

/** The measured times belong to this model, runtime and browser. */
const environment = (): string =>
  `${MEDIAPIPE_MODEL} ${WASM_BASE} ${globalThis.navigator?.userAgent ?? ''}`

export class MediaPipePoseEstimator implements PoseEstimator {
  readonly model = MEDIAPIPE_MODEL
  /** The delegate running now: chosen per device by measuring (./delegates.ts). */
  delegate: Delegate | null = null
  private landmarker: PoseLandmarker | null = null
  private loading: Promise<void> | null = null
  private create: ((delegate: Delegate) => Promise<PoseLandmarker>) | null = null
  private profile: DelegateProfile = emptyProfile('')
  private warm = false
  /** Warm-up time spent on photos without a person, added to the first timed detection. */
  private coldMs = 0
  private done = 0
  private readonly storage: ProfileStorage | null
  private readonly now: () => number

  get backend(): Delegate | null {
    return this.delegate
  }

  constructor(options: MediaPipeOptions = {}) {
    this.storage = options.storage === undefined ? browserStorage() : options.storage
    this.now = options.now ?? (() => performance.now())
  }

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
    this.create = (delegate) =>
      PoseLandmarker.createFromOptions(vision, {
        // A fresh copy each time: a failed start may have consumed the buffer.
        baseOptions: { modelAssetBuffer: model.slice(), delegate },
        runningMode: 'IMAGE',
        numPoses: 2,
      })
    this.profile = loadProfile(environment(), this.storage)
    await this.use(chooseDelegate(this.profile, this.state()))
  }

  private state(): DelegateState {
    return { running: this.delegate, warm: this.warm, done: this.done }
  }

  private remember(profile: DelegateProfile): void {
    this.profile = profile
    saveProfile(profile, this.storage)
  }

  /** Starts `delegate`. One that fails is recorded, so the device stops trying it. */
  private async use(delegate: Delegate): Promise<void> {
    if (!this.create) throw new Error('Pose model not loaded.')
    try {
      const next = await this.create(delegate)
      this.landmarker?.close()
      this.landmarker = next
      this.delegate = delegate
      this.warm = false
      this.coldMs = 0
    } catch (error) {
      this.remember(recordFailure(this.profile, delegate))
      const other = chooseDelegate(this.profile, this.state())
      if (other === delegate || this.profile.times[other].failed) throw error
      if (other !== this.delegate || !this.landmarker) await this.use(other)
    }
  }

  // A shutter tap can arrive while a live sample is switching delegates.
  // Never replace or close a landmarker while another request is using it.
  private pending = Promise.resolve()
  detectImage(src: PoseSource): Promise<RawPose[]> {
    const result = this.pending.then(() => this.detect(src))
    this.pending = result.then(
      () => {},
      () => {},
    )
    return result
  }

  private async detect(src: PoseSource): Promise<RawPose[]> {
    await this.load()
    // Two attempts: a delegate that starts fine can still fail on first use (some GPUs).
    for (let attempt = 0; ; attempt++) {
      const wanted = chooseDelegate(this.profile, this.state())
      if (wanted !== this.delegate || !this.landmarker) await this.use(wanted)
      const { landmarker, delegate } = this
      if (!landmarker || !delegate) throw new Error('Pose model not loaded.')
      const started = this.now()
      let landmarks
      try {
        landmarks = landmarker.detect(src).landmarks
      } catch (error) {
        this.remember(recordFailure(this.profile, delegate))
        if (attempt > 0 || this.profile.times.CPU.failed === this.profile.times.GPU.failed) {
          throw error
        }
        continue
      }
      const ms = this.now() - started
      const poses = toRawPoses(landmarks, src, this.model)
      // Only detections that found a person are timed: without one the landmark model never
      // runs. A cold delegate's warm-up on such a photo still counts toward its first time.
      if (poses.length > 0) {
        const first = !this.warm
        this.remember(recordDetection(this.profile, delegate, first ? this.coldMs + ms : ms, first))
        this.warm = true
        this.coldMs = 0
        this.done += 1
      } else if (!this.warm) {
        this.coldMs += ms
      }
      return poses
    }
  }

  dispose(): void {
    this.landmarker?.close()
    this.landmarker = null
    this.loading = null
    this.create = null
    this.delegate = null
    this.warm = false
    this.coldMs = 0
    this.done = 0
  }
}
