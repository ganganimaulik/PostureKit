import type { Side, ViewId } from '../types'
import { ESTIMATOR_INPUTS } from './estimators'
import { keypointIndex } from './keypoints'
import { getView } from './views'

/**
 * BlazePose keypoint indices a view needs to see clearly: the direct keypoints of its required
 * AI landmarks plus the inputs of its required estimated landmarks. Side views read the near
 * side. Sorted ascending.
 */
export function requiredKeypoints(viewId: ViewId, nearSide?: Side): number[] {
  const view = getView(viewId)
  const near = nearSide ?? view.nearSide ?? 'R'
  const indices = new Set<number>()
  for (const def of view.landmarks) {
    if (!def.required) continue
    const side = def.side ?? near
    if (def.init.kind === 'ai') {
      indices.add(keypointIndex(def.init.keypoint, side))
    } else if (def.init.kind === 'estimated') {
      for (const input of ESTIMATOR_INPUTS[def.init.estimator]) {
        const sides: Side[] = input.side === 'both' ? ['R', 'L'] : [side]
        for (const s of sides) indices.add(keypointIndex(input.keypoint, s))
      }
    }
  }
  return [...indices].sort((a, b) => a - b)
}
