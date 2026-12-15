import { interior, type RawPose, type Side } from '@/core'
import type { MovementFrame } from '@/data'

export function measure(poses: RawPose[], side: Side): MovementFrame['pose'] {
  if (poses.length !== 1) return null
  const points = []
  for (const index of [11, 23, 25, 27]) {
    const p = poses[0]!.keypoints[index + (side === 'R' ? 1 : 0)]
    if (!p || !(p.visibility >= 0.5)) return null
    points.push({ x: p.x, y: p.y })
  }
  const hip = interior(points[0]!, points[1]!, points[2]!)
  const knee = interior(points[1]!, points[2]!, points[3]!)
  return Number.isFinite(hip + knee) ? { points, hip, knee } : null
}

export interface Rep {
  start: number
  bottom: number
  end: number
}

// Detection heuristics, not clinical ranges. Median filtering rejects isolated spikes.
// Require a standing frame on each side of a bend and reset after tracking loss.
export function detectReps(frames: MovementFrame[]): Rep[] {
  const reps: Rep[] = []
  let start = -1,
    bottom = -1,
    minimum = 180,
    last = -Infinity
  frames.forEach(({ pose, ms }, i) => {
    if (!pose) return
    if (ms - last > 350) {
      start = -1
      bottom = -1
      minimum = 180
    }
    last = ms
    const before = frames[i - 1],
      after = frames[i + 1]
    const knee =
      before?.pose && after?.pose && ms - before.ms < 350 && after.ms - ms < 350
        ? [before.pose.knee, pose.knee, after.pose.knee].sort((a, b) => a - b)[1]!
        : pose.knee
    // A brief return to standing can occupy a single sample. Accept it if
    // neighbouring samples also approach extension, never on an isolated spike.
    const upright = knee >= 155 || (pose.knee >= 155 && knee >= 150)
    if (upright) {
      if (start >= 0 && bottom > start && minimum <= 130 && ms - frames[start]!.ms >= 500) {
        reps.push({ start, bottom, end: i })
      }
      start = i
      bottom = -1
      minimum = 180
    } else if (
      start >= 0 &&
      (knee < minimum || (knee === minimum && pose.knee < (frames[bottom]?.pose?.knee ?? 180)))
    ) {
      minimum = knee
      bottom = i
    }
  })
  return reps
}

export function phaseAt(frames: MovementFrame[], reps: Rep[], i: number) {
  if (!frames[i]?.pose) return 'Tracking lost'
  const rep = reps.find((r) => i >= r.start && i <= r.end)
  if (!rep) return frames[i]!.pose!.knee >= 155 ? 'Standing' : 'Unclassified'
  if (i === rep.start || i === rep.end) return 'Standing'
  if (i === rep.bottom) return 'Bottom'
  return i < rep.bottom ? 'Descent' : 'Ascent'
}

export function keyFrames(frames: MovementFrame[], rep: Rep) {
  const { start, bottom, end } = rep
  const midway = (a: number, b: number) => {
    const target = (frames[a]!.ms + frames[b]!.ms) / 2
    let nearest = a
    for (let i = a + 1; i < b; i++)
      if (
        frames[i]!.pose &&
        (nearest === a || Math.abs(frames[i]!.ms - target) < Math.abs(frames[nearest]!.ms - target))
      )
        nearest = i
    return nearest
  }
  return [start, midway(start, bottom), bottom, midway(bottom, end), end]
}

export const visitLabel = (v: { createdAt: string; side: Side }) =>
  new Date(v.createdAt).toLocaleString() + ' · ' + (v.side === 'L' ? 'Left' : 'Right')
