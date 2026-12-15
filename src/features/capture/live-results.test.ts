import { expect, it } from 'vitest'
import { markerCentres } from './pelvic-markers'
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
  expect(read(poses).map((m) => m.key)).toContain('pelvic_level_ant')
  for (const pose of poses) for (const point of pose.keypoints) point.visibility = 0
  expect(read(poses)).toEqual([])
})

it('updates squat knee angle with movement and drops readings that need a hidden knee', async () => {
  const poses = await model.detectImage(frame, { view: 'squat_right' })
  const read = () => liveResults('squat_right', poses, frame).measurements
  const knee = () => read().find((m) => m.key === 'squat_knee_r')?.value
  const before = knee()
  expect(before).toContain('°')
  const point = poses[0]!.keypoints[26]!
  point.y += 60
  expect(knee()).not.toEqual(before)
  point.visibility = 0
  expect(read().map((m) => m.key)).toEqual(['squat_trunk_r'])
})

it('marks geometric readings, requires visible inputs and uses frame width for live offsets', async () => {
  const poses = await model.detectImage(frame, { view: 'anterior' })
  const read = () => liveResults('anterior', poses, frame)
  const row = (key: string) => read().measurements.find((m) => m.key === key)
  expect(row('head_tilt')?.estimated).toBe(false)
  expect(row('shoulder_level_ant')?.estimated).toBe(false)
  expect(row('pelvic_level_ant')?.estimated).toBe(true)
  expect(row('trunk_shift_ant')?.estimated).toBe(true)
  expect(read().plumbX).toBeCloseTo(300)
  const points = poses[0]!.keypoints
  points[7]!.x += 60
  expect(row('plumb_ant_head')).toMatchObject({
    estimated: true,
    value: '5.0% width – to the left',
  })
  points[24]!.visibility = 0
  expect(row('pelvic_level_ant')).toBeUndefined()
  expect(row('knee_alignment_R')).toBeUndefined()
  expect(row('plumb_ant_pelvis')).toBeUndefined()
  expect(row('shoulder_level_ant')).toBeDefined()
  points[28]!.x = -1
  expect(read().plumbX).toBeNull()
  expect(row('plumb_ant_head')).toBeUndefined()
})

it('distinguishes inward and outward knee bends on both sides', async () => {
  const poses = await model.detectImage(frame, { view: 'anterior' })
  for (const [side, idx, sign] of [
    ['R', 26, 1],
    ['L', 25, -1],
  ] as const) {
    const points = poses[0]!.keypoints
    const bend = () =>
      liveResults('anterior', poses, frame).measurements.find(
        (m) => m.key === 'knee_alignment_' + side,
      )
    points[idx]!.x = points[idx - 2]!.x + 20 * sign
    expect(bend()).toMatchObject({ estimated: true, value: expect.stringContaining('valgus') })
    points[idx]!.x -= 40 * sign
    expect(bend()?.value).toContain('varus')
  }
})

it('shows posterior pelvic and ankle alignment without substituting hidden heels', async () => {
  const poses = await model.detectImage(frame, { view: 'posterior' })
  const keys = () =>
    liveResults('posterior', poses, frame)
      .measurements.filter((m) => m.estimated)
      .map((m) => m.key)
  expect(keys()).toEqual(
    expect.arrayContaining([
      'pelvic_level_post',
      'spinal_alignment',
      'ankle_alignment_R',
      'ankle_alignment_L',
      'plumb_post_c7',
    ]),
  )
  poses[0]!.keypoints[30]!.visibility = 0
  expect(keys()).not.toContain('ankle_alignment_R')
  expect(keys()).toContain('ankle_alignment_L')
})

it.each(['lateral_right', 'lateral_left'] as const)(
  'uses only visible sources and explicit marker pairs for %s',
  async (view) => {
    const poses = await model.detectImage(frame, { view })
    const right = view === 'lateral_right'
    const suffix = right ? 'r' : 'l'
    const estimates = () =>
      liveResults(view, poses, frame)
        .measurements.filter((m) => m.estimated)
        .map((m) => m.key)
    expect(estimates()).toEqual(
      expect.arrayContaining([
        'cva_' + suffix,
        'shoulder_angle_' + suffix,
        'body_lean',
        'plumb_sag_tragus_' + suffix,
      ]),
    )
    expect(estimates()).not.toContain('pelvic_tilt_' + suffix)
    const read = liveResults(view, poses, frame, () => [
      { x: 260, y: right ? 400 : 410 },
      { x: 340, y: right ? 410 : 400 },
    ])
    expect(read.measurements.find((m) => m.key === 'pelvic_tilt_' + suffix)).toMatchObject({
      estimated: true,
      value: '7.1° – anterior tilt',
    })
    poses[0]!.keypoints[right ? 8 : 7]!.visibility = 0
    expect(estimates()).not.toContain('cva_' + suffix)
    expect(estimates()).not.toContain('shoulder_angle_' + suffix)
  },
)

it('finds two separate magenta dots and rejects ambiguous marker patterns', () => {
  const image = { width: 60, height: 30, data: new Uint8ClampedArray(60 * 30 * 4) }
  const dot = (cx: number, cy: number) => {
    for (let x = cx - 2; x <= cx + 2; x++)
      for (let y = cy - 2; y <= cy + 2; y++)
        image.data.set([240, 30, 205, 255], 4 * (y * image.width + x))
  }
  dot(45, 10)
  expect(markerCentres(image)).toEqual([])
  dot(12, 17)
  expect(markerCentres(image)).toEqual([
    { x: 12, y: 17 },
    { x: 45, y: 10 },
  ])
  dot(30, 12)
  expect(markerCentres(image)).toEqual([])
})
