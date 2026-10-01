// Post-processing of detected poses (docs/SPEC.md §7): left/right sanity, near side, facing
// direction and mapping to the view's landmarks. Pure functions over image-px keypoints.

import {
  defaultAnteriorSign,
  deriveAnteriorSign,
  getView,
  initialLandmarks,
  keypointIndex,
  otherSide,
  type Landmark,
  type PairedKeypoint,
  type RawPose,
  type Side,
  type ViewCalibration,
  type ViewId,
} from '@/core'
import { ALL_PAIRS } from './pairs'
import { largestFirst } from './poses'

/** A near side is rejected when the other side is this much more visible on average. */
export const NEAR_SIDE_VISIBILITY_MARGIN = 0.2

/** The pairs used for the left/right sanity check. */
const SANITY_PAIRS: readonly PairedKeypoint[] = ['shoulder', 'hip', 'knee', 'ankle']

/** The near-side keypoints compared for visibility (ear down to the foot). */
const SIDE_KEYPOINTS: readonly PairedKeypoint[] = [
  'ear',
  'shoulder',
  'elbow',
  'wrist',
  'hip',
  'knee',
  'ankle',
  'heel',
  'footIndex',
]

/** Swaps every left/right keypoint pair. */
export function swapLeftRight(pose: RawPose): RawPose {
  const keypoints = [...pose.keypoints]
  for (const [l, r] of ALL_PAIRS) {
    const left = pose.keypoints[l]
    const right = pose.keypoints[r]
    if (left && right) {
      keypoints[l] = right
      keypoints[r] = left
    }
  }
  return { ...pose, keypoints }
}

/**
 * In the front view the subject's left must be on the image's right (larger x); from behind it
 * must be on the image's left. If most of the shoulder/hip/knee/ankle pairs disagree, MediaPipe
 * mixed the sides up: swap every pair.
 */
export function fixLeftRight(viewId: ViewId, pose: RawPose): { pose: RawPose; swapped: boolean } {
  const kind = getView(viewId).kind
  if (kind === 'side') return { pose, swapped: false }
  // Front: the subject's left is image-right. Back and heel close-up: image-left.
  const leftShouldBeRight = kind === 'front'
  let compared = 0
  let wrong = 0
  for (const name of SANITY_PAIRS) {
    const left = pose.keypoints[keypointIndex(name, 'L')]
    const right = pose.keypoints[keypointIndex(name, 'R')]
    if (!left || !right) continue
    compared++
    if (leftShouldBeRight ? left.x < right.x : left.x > right.x) wrong++
  }
  const swapped = compared > 0 && wrong > compared / 2
  return { pose: swapped ? swapLeftRight(pose) : pose, swapped }
}

const meanVisibility = (pose: RawPose, side: Side): number => {
  const values = SIDE_KEYPOINTS.map(
    (name) => pose.keypoints[keypointIndex(name, side)]?.visibility ?? 0,
  )
  return values.reduce((sum, v) => sum + v, 0) / values.length
}

/**
 * Side views use the side they name, unless the other side is clearly more visible (by more
 * than 0.2 on average): then the other side is used and the view may be the wrong one.
 */
export function chooseNearSide(viewId: ViewId, pose: RawPose): { side: Side; mismatch: boolean } {
  const named = getView(viewId).nearSide ?? 'R'
  const other = otherSide(named)
  const mismatch =
    meanVisibility(pose, other) > meanVisibility(pose, named) + NEAR_SIDE_VISIBILITY_MARGIN
  return { side: mismatch ? other : named, mismatch }
}

export interface PostprocessResult {
  /** The pose used (largest person, sides corrected), or null if nobody was found. */
  pose: RawPose | null
  personCount: number
  swappedSides: boolean
  /** Side views: the near side used, and whether it isn't the one the view names. */
  nearSide?: Side
  nearSideMismatch: boolean
  landmarks: Landmark[]
  calibration: ViewCalibration
}

export function postprocessPose(
  viewId: ViewId,
  poses: readonly RawPose[],
  size: { width: number; height: number },
): PostprocessResult {
  const view = getView(viewId)
  const [largest] = largestFirst(poses)
  const isSide = view.kind === 'side'
  const calibration: ViewCalibration = { rollCorrectionDeg: 0 }

  if (!largest) {
    if (isSide) calibration.anteriorSign = defaultAnteriorSign(viewId)
    return {
      pose: null,
      personCount: 0,
      swappedSides: false,
      nearSideMismatch: false,
      landmarks: initialLandmarks(viewId, null, size),
      calibration,
    }
  }

  const { pose, swapped } = fixLeftRight(viewId, largest)
  let nearSide: Side | undefined
  let nearSideMismatch = false
  if (isSide) {
    const near = chooseNearSide(viewId, pose)
    nearSide = near.side
    nearSideMismatch = near.mismatch
    calibration.anteriorSign = deriveAnteriorSign(
      pose.keypoints,
      near.side,
      defaultAnteriorSign(viewId),
    )
  }

  return {
    pose,
    personCount: poses.length,
    swappedSides: swapped,
    nearSide,
    nearSideMismatch,
    landmarks: initialLandmarks(viewId, pose, {
      ...size,
      nearSide,
      anteriorSign: calibration.anteriorSign,
    }),
    calibration,
  }
}

/**
 * Re-run AI (docs/SPEC.md §7): fresh positions replace only unconfirmed landmarks. Confirmed
 * (including moved) landmarks stay as they are; landmarks the fresh run didn't place are kept.
 */
export function mergeRerun(existing: readonly Landmark[], fresh: readonly Landmark[]): Landmark[] {
  const freshById = new Map(fresh.map((l) => [l.id, l]))
  const merged = existing.map((l) => (l.confirmed ? l : (freshById.get(l.id) ?? l)))
  const known = new Set(existing.map((l) => l.id))
  return [...merged, ...fresh.filter((l) => !known.has(l.id))]
}
