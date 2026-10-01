// Post-capture check on the normalised still (docs/SPEC.md §6). Warnings only: it never blocks.

import {
  getView,
  keypointIndex,
  NOSE,
  PAIRED_KEYPOINTS,
  requiredKeypoints,
  type PairedKeypoint,
  type Side,
  type ViewId,
} from '@/core'
import type { PostprocessResult } from './postprocess'

export type CaptureWarningCode =
  /** The pose model couldn't run (e.g. offline before it was ever downloaded). */
  | 'no-ai'
  | 'no-person'
  | 'multiple-people'
  | 'wrong-view'
  | 'cut-off'
  | 'low-visibility'
  | 'too-small'
  | 'too-large'
  | 'not-side-on'

export interface CaptureWarning {
  code: CaptureWarningCode
  message: string
}

export const CAPTURE_CHECK = {
  /** Required keypoints need visibility ≥ 0.5 (docs/SPEC.md §6). */
  minVisibility: 0.5,
  /** Body height should be 60–90 % of the frame (docs/SPEC.md §6). */
  bodyHeight: { min: 0.6, max: 0.9 },
  /**
   * Side views: shoulder width above this fraction of torso length isn't side-on. A heuristic
   * (front-on is about 0.8, side-on under 0.2); tune on real photos.
   */
  maxSideOnShoulderRatio: 0.4,
} as const

const PART_NAMES: Readonly<Record<PairedKeypoint, string>> = {
  eye: 'eye',
  eyeOuter: 'outer eye corner',
  ear: 'ear',
  shoulder: 'shoulder',
  elbow: 'elbow',
  wrist: 'wrist',
  hip: 'hip',
  knee: 'knee',
  ankle: 'ankle',
  heel: 'heel',
  footIndex: 'toes',
}

const SIDE_WORD: Readonly<Record<Side, string>> = { R: 'right', L: 'left' }

/** "right ankle", "nose" */
export function keypointName(index: number): string {
  if (index === NOSE) return 'nose'
  for (const [name, pair] of Object.entries(PAIRED_KEYPOINTS) as [
    PairedKeypoint,
    { L: number; R: number },
  ][]) {
    if (pair.L === index) return `left ${PART_NAMES[name]}`
    if (pair.R === index) return `right ${PART_NAMES[name]}`
  }
  return `keypoint ${index}`
}

const HEAD = [NOSE, keypointIndex('ear', 'L'), keypointIndex('ear', 'R')]
const FEET = (['heel', 'footIndex'] as const).flatMap((name) => [
  keypointIndex(name, 'L'),
  keypointIndex(name, 'R'),
])

export function checkCapture(
  viewId: ViewId,
  result: Pick<PostprocessResult, 'pose' | 'personCount' | 'nearSide' | 'nearSideMismatch'>,
  size: { width: number; height: number },
): CaptureWarning[] {
  const view = getView(viewId)
  const { pose } = result
  if (!pose) {
    return [
      {
        code: 'no-person',
        message:
          view.kind === 'feet'
            ? "The legs weren't found in this photo. Place the landmarks by hand."
            : 'No person was found in this photo. Retake it, or place the landmarks by hand.',
      },
    ]
  }

  const warnings: CaptureWarning[] = []
  const point = (index: number) => pose.keypoints[index]
  const visible = (index: number) => (point(index)?.visibility ?? 0) >= CAPTURE_CHECK.minVisibility
  const inside = (index: number) => {
    const p = point(index)
    return !!p && p.x >= 0 && p.x <= size.width && p.y >= 0 && p.y <= size.height
  }
  const clear = (index: number) => visible(index) && inside(index)

  if (result.personCount > 1) {
    warnings.push({
      code: 'multiple-people',
      message:
        'More than one person is in the photo. The largest was used; retake with only the patient in view.',
    })
  }

  if (result.nearSideMismatch && result.nearSide) {
    warnings.push({
      code: 'wrong-view',
      message: `Is this the correct view? The patient's ${SIDE_WORD[result.nearSide]} side seems to face the camera.`,
    })
  }

  if (view.kind !== 'feet' && (!HEAD.some(clear) || !FEET.some(clear))) {
    warnings.push({
      code: 'cut-off',
      message: 'The head or feet are cut off. Fit the whole body in the frame.',
    })
  }

  const hidden = requiredKeypoints(viewId, result.nearSide).filter((index) => !clear(index))
  if (hidden.length > 0) {
    warnings.push({
      code: 'low-visibility',
      message: `Hard to see: ${hidden.map(keypointName).join(', ')}. Check clothing, lighting and that nothing blocks them.`,
    })
  }

  if (view.kind !== 'feet') {
    // Every keypoint, visible or not: feet hidden under a desk still belong to the body, and
    // keypoints predicted beyond the edges show how far it overflows the frame.
    const ys = pose.keypoints.map((k) => k.y)
    const bodyHeight = ys.length > 1 ? (Math.max(...ys) - Math.min(...ys)) / size.height : 0
    if (bodyHeight < CAPTURE_CHECK.bodyHeight.min) {
      warnings.push({
        code: 'too-small',
        message:
          'The patient is small in the frame. Move closer or zoom in so they fill most of its height.',
      })
    } else if (bodyHeight > CAPTURE_CHECK.bodyHeight.max) {
      warnings.push({
        code: 'too-large',
        message:
          'The patient fills the whole frame. Step back to leave space above the head and below the feet.',
      })
    }
  }

  if (view.kind === 'side') {
    const [ls, rs, lh, rh] = [
      point(keypointIndex('shoulder', 'L')),
      point(keypointIndex('shoulder', 'R')),
      point(keypointIndex('hip', 'L')),
      point(keypointIndex('hip', 'R')),
    ]
    if (ls && rs && lh && rh) {
      const shoulderWidth = Math.abs(ls.x - rs.x)
      // Along the trunk, so a patient leaning forward at a desk still reads as side-on.
      const torsoLength = Math.hypot(
        (ls.x + rs.x - lh.x - rh.x) / 2,
        (ls.y + rs.y - lh.y - rh.y) / 2,
      )
      if (torsoLength > 0 && shoulderWidth / torsoLength > CAPTURE_CHECK.maxSideOnShoulderRatio) {
        warnings.push({
          code: 'not-side-on',
          message: "The patient doesn't look side-on. Turn them so their side faces the camera.",
        })
      }
    }
  }

  return warnings
}
