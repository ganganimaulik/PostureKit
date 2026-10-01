import type { RawPose, ViewId } from '@/core'
import { FAKE_POSES } from './fixtures'
import type { LoadProgress, PoseEstimator, PoseSource } from './types'

/**
 * Returns the fixture pose for the view, scaled to the image (docs/SPEC.md §7). Active when
 * VITE_POSE_ESTIMATOR=fake: unit and e2e tests, and offline UI work.
 */
export class FakePoseEstimator implements PoseEstimator {
  readonly model = 'fake-1'

  async load(onProgress?: (progress: LoadProgress) => void): Promise<void> {
    onProgress?.({ stage: 'model', loaded: 1, total: 1 })
    onProgress?.({ stage: 'runtime' })
  }

  async detectImage(src: PoseSource, opts: { view: ViewId }): Promise<RawPose[]> {
    const points = FAKE_POSES[opts.view]
    if (!points) return []
    return [
      {
        model: this.model,
        keypoints: points.map(([x, y, visibility]) => ({
          x: x * src.width,
          y: y * src.height,
          visibility,
        })),
      },
    ]
  }

  dispose(): void {}
}
