// Facing direction for side views (docs/SPEC.md §7): anteriorSign = 1 if the patient faces
// image-right, else -1. From the near-side nose.x − ear.x, falling back to
// foot_index.x − heel.x, then to the view default.

import type { Keypoint, Side } from '../types'
import { FACING_MIN_VISIBILITY } from './constants'
import { keypointIndex, NOSE } from './keypoints'

export function deriveAnteriorSign(
  keypoints: readonly Keypoint[],
  nearSide: Side,
  viewDefault: 1 | -1,
): 1 | -1 {
  const visible = (index: number): Keypoint | undefined => {
    const k = keypoints[index]
    return k && k.visibility >= FACING_MIN_VISIBILITY ? k : undefined
  }

  const nose = visible(NOSE)
  const ear = visible(keypointIndex('ear', nearSide))
  if (nose && ear && nose.x !== ear.x) return nose.x > ear.x ? 1 : -1

  const heel = visible(keypointIndex('heel', nearSide))
  const toe = visible(keypointIndex('footIndex', nearSide))
  if (heel && toe && toe.x !== heel.x) return toe.x > heel.x ? 1 : -1

  return viewDefault
}
