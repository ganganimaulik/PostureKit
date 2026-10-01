import type { ImageSize, Landmark, ViewId } from '@/core'
import { loadPoseEstimator, postprocessPose } from '@/pose'

/** Fresh AI landmarks for a stored photo (Re-run AI, docs/SPEC.md §7). */
export async function detectLandmarks(
  view: ViewId,
  image: Blob,
  size: ImageSize,
): Promise<Landmark[]> {
  const bitmap = await createImageBitmap(image)
  try {
    const estimator = await loadPoseEstimator()
    const poses = await estimator.detectImage(bitmap, { view })
    return postprocessPose(view, poses, size).landmarks
  } finally {
    bitmap.close()
  }
}
