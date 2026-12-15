import { keypointIndex, NOSE, type RawPose, type Side, type ViewId } from '@/core'
import { CAPTURE_CHECK } from '@/pose'

/** Classify raw, unmirrored landmarks before view-specific left/right correction.
 * Ratios are heuristic. Leave gaps at transitions instead of forcing a match. */
export function detectView(
  poses: readonly RawPose[],
  size: { width: number; height: number },
): ViewId | undefined {
  const pose = poses[0]
  if (!pose || poses.length !== 1) return
  const point = (index: number, min: number = CAPTURE_CHECK.minVisibility) => {
    const p = pose.keypoints[index]
    if (p && p.visibility >= min && p.x >= 0 && p.x <= size.width && p.y >= 0 && p.y <= size.height)
      return p
  }
  // The far shoulder and hip can be partly occluded in profile.
  const left = point(keypointIndex('shoulder', 'L'), 0.2)
  const right = point(keypointIndex('shoulder', 'R'), 0.2)
  const lh = point(keypointIndex('hip', 'L'), 0.2)
  const rh = point(keypointIndex('hip', 'R'), 0.2)
  if (!left || !right || !lh || !rh) return
  const dx = left.x - right.x
  const height = (lh.y + rh.y - left.y - right.y) / 2
  if (height <= 0) return
  const torso = Math.hypot(height, (lh.x + rh.x - left.x - right.x) / 2)
  const width = Math.abs(dx) / torso
  const leg = (side: Side) => {
    const hip = point(keypointIndex('hip', side))
    const knee = point(keypointIndex('knee', side))
    const ankle = point(keypointIndex('ankle', side))
    if (!hip || !knee || !ankle || ankle.y <= knee.y) return
    return { hip, knee, ankle, thigh: (knee.y - hip.y) / torso, shin: (ankle.y - knee.y) / torso }
  }
  if (width >= 0.38 && Math.sign(dx) * (lh.x - rh.x) > 0.18 * torso) {
    if (
      Math.min(left.visibility, right.visibility, lh.visibility, rh.visibility) <
      CAPTURE_CHECK.minVisibility
    )
      return
    const l = leg('L'),
      r = leg('R')
    if (!l || !r) return
    // A bent thigh projects to a much shorter vertical span in a front squat.
    if (dx > 0 && [l, r].every((p) => p.thigh < 0.5 && p.thigh < 0.7 * p.shin)) return 'squat_front'
    if ([l, r].every((p) => p.thigh > 0.53 && p.shin > 0.35))
      return dx > 0 ? 'anterior' : 'posterior'
    return
  }
  if (width > 0.29 || Math.abs(lh.x - rh.x) > 0.22 * torso) return

  // Face and foot direction must agree when both are clear.
  const directions: number[] = []
  const nose = point(NOSE)
  for (const side of ['L', 'R'] as const) {
    const ear = point(keypointIndex('ear', side))
    const heel = point(keypointIndex('heel', side))
    const toe = point(keypointIndex('footIndex', side))
    if (nose && ear && Math.abs(nose.x - ear.x) > 0.07 * torso)
      directions.push(Math.sign(nose.x - ear.x))
    if (toe && heel && Math.abs(toe.x - heel.x) > 0.1 * torso)
      directions.push(Math.sign(toe.x - heel.x))
  }
  const facing = directions[0]
  if (!facing || directions.some((d) => d !== facing)) return
  const side = facing > 0 ? 'R' : 'L'
  const shoulder = point(keypointIndex('shoulder', side))
  const near = leg(side)
  if (!near || !shoulder) return
  const { hip, knee, ankle, thigh, shin } = near
  const reach = (facing * (knee.x - hip.x)) / torso
  if (thigh > 0.53 && shin > 0.35 && Math.abs(reach) < 0.38)
    return side === 'R' ? 'lateral_right' : 'lateral_left'
  if (reach < 0.32 || thigh > 0.5) return
  const lean = (facing * (shoulder.x - hip.x)) / torso
  const kneeForward = (facing * (knee.x - ankle.x)) / torso
  if (lean > 0.32 || kneeForward > 0.23 || thigh < -0.15)
    return side === 'R' ? 'squat_right' : 'squat_left'
  if (Math.abs(thigh) < 0.2 && Math.abs(kneeForward) < 0.17 && Math.abs(lean) < 0.24)
    return side === 'R' ? 'sit_right' : 'sit_left'
}

/** Require a continuous second of agreement. Discard stale evidence after a camera stall. */
export function stableView() {
  let candidate: ViewId | undefined
  let since = 0
  let last = 0
  return (view: ViewId | undefined, now: number) => {
    if (candidate !== view || now - last > 750) since = now
    candidate = view
    last = now
    return now - since >= 1000 ? candidate : undefined
  }
}
