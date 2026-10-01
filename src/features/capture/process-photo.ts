// The capture pipeline (docs/SPEC.md §6–7): normalise the photo, detect the pose, post-process,
// run the post-capture check, then store the photo and its initial landmarks.

import type { RawPose, ViewId } from '@/core'
import { viewsRepo } from '@/data'
import { normalizePhoto } from '@/lib/image'
import { checkCapture, loadPoseEstimator, postprocessPose, type CaptureWarning } from '@/pose'

export type ProcessStage = 'preparing' | 'loading-model' | 'detecting' | 'saving'

export const STAGE_LABELS: Readonly<Record<ProcessStage, string>> = {
  preparing: 'Preparing the photo…',
  'loading-model': 'Loading the pose model…',
  detecting: 'Finding landmarks…',
  saving: 'Saving…',
}

export interface ProcessResult {
  warnings: CaptureWarning[]
  /** Pose detection time, for the < 3 s target (docs/SPEC.md §11). */
  detectMs: number
  personCount: number
}

export const NO_AI_WARNING: CaptureWarning = {
  code: 'no-ai',
  message:
    "The pose model couldn't run, so the landmarks start from a template. Place them by hand, or re-run AI later.",
}

export async function processPhoto(options: {
  assessmentId: string
  view: ViewId
  source: Blob | HTMLCanvasElement
  onStage?: (stage: ProcessStage) => void
}): Promise<ProcessResult> {
  const { assessmentId, view, source, onStage } = options
  onStage?.('preparing')
  const photo = await normalizePhoto(source)

  // Without the model (e.g. offline on first use) the photo is still saved, with template
  // landmarks for the clinician to place.
  let poses: RawPose[] = []
  let poseModel = 'none'
  let detectStart = 0
  let detectMs = 0
  let backend: string | null | undefined
  let aiFailed = false
  try {
    onStage?.('loading-model')
    const estimator = await loadPoseEstimator()
    onStage?.('detecting')
    detectStart = performance.now()
    poses = await estimator.detectImage(photo.canvas, { view })
    detectMs = performance.now() - detectStart
    backend = estimator.backend
    poseModel = estimator.model
  } catch {
    aiFailed = true
  }
  if (!aiFailed) {
    // Shows in DevTools' performance panel; the local photo run (npm run test:photos) reads it.
    performance.measure(`pose-detect ${view}`, {
      start: detectStart,
      duration: detectMs,
      detail: { backend },
    })
  }
  const result = postprocessPose(view, poses, photo)
  const warnings = aiFailed ? [NO_AI_WARNING] : checkCapture(view, result, photo)

  onStage?.('saving')
  await viewsRepo.saveCapture({
    assessmentId,
    view,
    image: photo.blob,
    width: photo.width,
    height: photo.height,
    landmarks: result.landmarks,
    calibration: result.calibration,
    poseModel,
    captureWarnings: warnings,
  })
  return { warnings, detectMs, personCount: result.personCount }
}
