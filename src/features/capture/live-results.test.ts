import { expect, it } from 'vitest'
import { FakePoseEstimator } from '@/pose/fake'
import { liveResults } from './live-results'

const frame = { width: 600, height: 900 } as HTMLCanvasElement
const model = new FakePoseEstimator()

it.each([
  'anterior',
  'posterior',
  'lateral_right',
  'lateral_left',
  'sit_right',
  'sit_left',
] as const)('shows live readings for %s', async (view) => {
  const poses = await model.detectImage(frame, { view })
  const result = liveResults(view, poses, frame)
  expect(result.measurements.length).toBeGreaterThan(0)
  expect(result.measurements[0]?.value).toContain('°')
})

it('suppresses readings for missing or ambiguous poses and hidden landmarks', async () => {
  const poses = await model.detectImage(frame, { view: 'anterior' })
  const read = (input: typeof poses) => liveResults('anterior', input, frame).measurements
  expect(read([])).toEqual([])
  expect(read([...poses, ...poses])).toEqual([])
  expect(read(poses).map((m) => m.key)).toContain('shoulder_level_ant')
  expect(read(poses).map((m) => m.key)).not.toContain('pelvic_level_ant')
  for (const pose of poses) for (const point of pose.keypoints) point.visibility = 0
  expect(read(poses)).toEqual([])
})
