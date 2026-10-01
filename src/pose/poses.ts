import type { RawPose } from '@/core'

/** Area of the keypoints' bounding box: the largest person is the one nearest the camera. */
export function poseArea(pose: RawPose): number {
  const xs = pose.keypoints.map((k) => k.x)
  const ys = pose.keypoints.map((k) => k.y)
  if (xs.length === 0) return 0
  return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys))
}

export const largestFirst = (poses: readonly RawPose[]): RawPose[] =>
  [...poses].sort((a, b) => poseArea(b) - poseArea(a))

interface NormalizedLandmarkLike {
  x: number
  y: number
  visibility?: number
}

/** MediaPipe returns normalised coordinates; convert to image px right away (docs/SPEC.md §7). */
export function toRawPoses(
  landmarks: readonly (readonly NormalizedLandmarkLike[])[],
  size: { width: number; height: number },
  model: string,
): RawPose[] {
  return largestFirst(
    landmarks.map((points) => ({
      model,
      keypoints: points.map((p) => ({
        x: p.x * size.width,
        y: p.y * size.height,
        visibility: p.visibility ?? 0,
      })),
    })),
  )
}
