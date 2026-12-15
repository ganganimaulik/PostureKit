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

  async detectImage(
    src: PoseSource,
    opts: { view: ViewId; movementMs?: number },
  ): Promise<RawPose[]> {
    let points = FAKE_POSES[opts.view]
    // A two-second squat cycle for camera integration tests.
    if (
      opts.movementMs !== undefined &&
      (opts.view === 'squat_left' || opts.view === 'squat_right')
    ) {
      const standing = FAKE_POSES[opts.view === 'squat_left' ? 'lateral_left' : 'lateral_right']!
      const t = Math.max(0, (0.7 - Math.cos((opts.movementMs * Math.PI) / 1000)) / 1.7)
      points = points?.map(([x, y, v], i) => {
        const [sx, sy] = standing[i]!
        return [sx + (x - sx) * t, sy + (y - sy) * t, v] as const
      })
    }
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
