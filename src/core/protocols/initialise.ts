// Initial landmarks for a view (docs/SPEC.md §7 "Mapping"). Landmarks with a direct keypoint get
// source 'ai' and confidence = visibility; the rest get a geometric estimate (source
// 'estimated'). With no pose, every auto-placed landmark comes from the default template
// (all 'estimated'). Manual-only landmarks are never auto-placed.
//
// The pose must already be post-processed (left/right sanity, near side, facing: M3's
// pose/postprocess.ts); this module only maps it.

import { levelFrame } from '../geometry/frame'
import type { ImageSize, Keypoint, Landmark, Point, RawPose, Side, ViewId } from '../types'
import { ESTIMATORS } from './estimators'
import { keypointIndex, type PairedKeypoint } from './keypoints'
import { templatePosition } from './templates'
import { defaultAnteriorSign, getView } from './views'

export interface InitContext extends ImageSize {
  rollCorrectionDeg?: number
  /** Side views: the side facing the camera. Defaults to the side the view names. */
  nearSide?: Side
  /** Side views: facing direction. Defaults to the view default. */
  anteriorSign?: 1 | -1
  /** Heel close-up: places CALF 15 cm above ACH_MID when set. */
  pxPerCm?: number
}

const estimated = (id: string, p: Point): Landmark => ({
  id,
  x: p.x,
  y: p.y,
  source: 'estimated',
  confirmed: false,
})

export function initialLandmarks(
  viewId: ViewId,
  pose: RawPose | null,
  ctx: InitContext,
): Landmark[] {
  const view = getView(viewId)
  const anteriorSign = ctx.anteriorSign ?? defaultAnteriorSign(viewId)
  const nearSide = ctx.nearSide ?? view.nearSide ?? 'R'
  const frame = levelFrame(ctx, ctx.rollCorrectionDeg ?? 0)

  const keypoint = (name: PairedKeypoint, side: Side): Keypoint | null =>
    pose?.keypoints[keypointIndex(name, side)] ?? null
  const levelKeypoint = (name: PairedKeypoint, side: Side): Point | null => {
    const k = keypoint(name, side)
    return k ? frame.toLevel(k) : null
  }

  const landmarks: Landmark[] = []
  for (const def of view.landmarks) {
    const { init } = def
    if (init.kind === 'manual') continue
    const side = def.side ?? nearSide

    let placed: Landmark | null = null
    if (pose && init.kind === 'ai') {
      const k = keypoint(init.keypoint, side)
      if (k) {
        placed = {
          id: def.id,
          x: k.x,
          y: k.y,
          source: 'ai',
          confirmed: false,
          confidence: k.visibility,
        }
      }
    } else if (pose && init.kind === 'estimated') {
      const p = ESTIMATORS[init.estimator]({
        kp: levelKeypoint,
        side,
        anteriorSign,
        pxPerCm: ctx.pxPerCm,
      })
      if (p) placed = estimated(def.id, frame.fromLevel(p))
    }

    // No pose, or the pose lacks the keypoints this landmark needs.
    if (!placed) {
      const p = templatePosition(viewId, def.id, ctx, anteriorSign)
      if (p) placed = estimated(def.id, p)
    }
    if (placed) landmarks.push(placed)
  }
  return landmarks
}
