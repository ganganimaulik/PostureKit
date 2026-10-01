// Geometric estimates for landmarks without a direct keypoint (docs/SPEC.md §8.1). Inputs and
// outputs are level-frame points (x right, y up), so "up" and "posterior" follow the corrected
// vertical. Constants live in ./constants.

import type { Point, Side } from '../types'
import { distance, lerp, midpoint, point } from '../geometry/vector'
import { ESTIMATOR } from './constants'
import { otherSide, type PairedKeypoint } from './keypoints'
import type { EstimatorId } from './views'

export interface EstimatorInput {
  /** Level-frame position of a keypoint, or null if the pose doesn't have it. */
  kp(name: PairedKeypoint, side: Side): Point | null
  /** The landmark's side (front, back and heel views) or the near side (side views). */
  side: Side
  anteriorSign: 1 | -1
  pxPerCm?: number
}

type Estimator = (input: EstimatorInput) => Point | null

/**
 * The keypoints each estimator reads: on the landmark's own side, or on both sides. The
 * post-capture check uses this to know which keypoints a view needs to see clearly.
 */
export const ESTIMATOR_INPUTS: Readonly<
  Record<EstimatorId, readonly { keypoint: PairedKeypoint; side: 'own' | 'both' }[]>
> = {
  asis: [
    { keypoint: 'hip', side: 'own' },
    { keypoint: 'shoulder', side: 'own' },
  ],
  tibialTuberosity: [
    { keypoint: 'knee', side: 'own' },
    { keypoint: 'ankle', side: 'own' },
  ],
  c7Posterior: [{ keypoint: 'shoulder', side: 'both' }],
  psis: [
    { keypoint: 'hip', side: 'both' },
    { keypoint: 'shoulder', side: 'own' },
  ],
  achillesMid: [
    { keypoint: 'heel', side: 'own' },
    { keypoint: 'ankle', side: 'own' },
  ],
  achillesInsertion: [
    { keypoint: 'heel', side: 'own' },
    { keypoint: 'ankle', side: 'own' },
  ],
  calf: [
    { keypoint: 'heel', side: 'own' },
    { keypoint: 'ankle', side: 'own' },
    { keypoint: 'knee', side: 'own' },
  ],
  heelBase: [{ keypoint: 'heel', side: 'own' }],
  c7Lateral: [
    { keypoint: 'shoulder', side: 'own' },
    { keypoint: 'ear', side: 'own' },
  ],
}

const up = (p: Point, d: number): Point => ({ x: p.x, y: p.y + d })

function achillesMid({ kp, side }: EstimatorInput): Point | null {
  const heel = kp('heel', side)
  const ankle = kp('ankle', side)
  return heel && ankle ? point(heel.x, ankle.y) : null
}

export const ESTIMATORS: Readonly<Record<EstimatorId, Estimator>> = {
  // Hip keypoint moved up by 10 % of the hip-to-shoulder distance.
  asis: ({ kp, side }) => {
    const hip = kp('hip', side)
    const shoulder = kp('shoulder', side)
    return hip && shoulder ? up(hip, ESTIMATOR.asisUp * distance(hip, shoulder)) : null
  },

  // PAT + 0.12 × (ankle keypoint − knee keypoint); PAT is the knee keypoint.
  tibialTuberosity: ({ kp, side }) => {
    const knee = kp('knee', side)
    const ankle = kp('ankle', side)
    return knee && ankle ? lerp(knee, ankle, ESTIMATOR.tibialTuberosityAlongShin) : null
  },

  // Midpoint of the shoulders moved up by 15 % of shoulder width.
  c7Posterior: ({ kp }) => {
    const r = kp('shoulder', 'R')
    const l = kp('shoulder', 'L')
    return r && l ? up(midpoint(r, l), ESTIMATOR.c7PosteriorUp * distance(r, l)) : null
  },

  // Hip keypoint moved up by 10 % of the hip-to-shoulder distance and 25 % of the way toward
  // the hip midpoint.
  psis: ({ kp, side }) => {
    const hip = kp('hip', side)
    const otherHip = kp('hip', otherSide(side))
    const shoulder = kp('shoulder', side)
    if (!hip || !otherHip || !shoulder) return null
    const towardMidline = lerp(hip, midpoint(hip, otherHip), ESTIMATOR.psisTowardMidline)
    return up(towardMidline, ESTIMATOR.psisUp * distance(hip, shoulder))
  },

  // Heel keypoint's x, ankle keypoint's y.
  achillesMid,

  // At the heel's x, halfway from the heel up to the ankle keypoint's height.
  achillesInsertion: ({ kp, side }) => {
    const heel = kp('heel', side)
    const ankle = kp('ankle', side)
    if (!heel || !ankle) return null
    return point(heel.x, heel.y + ESTIMATOR.achillesInsertionHeelToAnkle * (ankle.y - heel.y))
  },

  // 15 cm above ACH_MID if calibrated, otherwise up by 35 % of the knee-to-ankle distance.
  calf: (input) => {
    const mid = achillesMid(input)
    if (!mid) return null
    if (input.pxPerCm !== undefined && input.pxPerCm > 0) {
      return up(mid, ESTIMATOR.calfAboveAchillesCm * input.pxPerCm)
    }
    const knee = input.kp('knee', input.side)
    const ankle = input.kp('ankle', input.side)
    return knee && ankle ? up(mid, ESTIMATOR.calfUpKneeToAnkle * distance(knee, ankle)) : null
  },

  // Heel keypoint, marked as estimated: the keypoint isn't exactly the base of the heel.
  heelBase: ({ kp, side }) => kp('heel', side),

  // Posterior to the shoulder keypoint by 25 % of the shoulder-to-ear distance, 30 % of the way
  // from shoulder height to ear height. Used by the lateral and sitting views.
  c7Lateral: ({ kp, side, anteriorSign }) => {
    const shoulder = kp('shoulder', side)
    const ear = kp('ear', side)
    if (!shoulder || !ear) return null
    return point(
      shoulder.x - anteriorSign * ESTIMATOR.c7LateralPosterior * distance(shoulder, ear),
      shoulder.y + ESTIMATOR.c7LateralHeight * (ear.y - shoulder.y),
    )
  },
}
