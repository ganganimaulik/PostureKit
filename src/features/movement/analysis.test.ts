import { expect, it } from 'vitest'
import { detectReps, keyFrames, measure, phaseAt } from './analysis'

const squat = [170, 160, 140, 110, 90, 110, 140, 160, 170]
const frames = (angles: (number | null)[]) =>
  angles.map((knee, i) => ({
    ms: i * 100,
    endByte: i + 1,
    pose: knee === null ? null : { points: [], knee, hip: 150 },
  }))

it('segments complete repetitions and locates phase frames', () => {
  const set = frames([...squat, ...squat])
  const reps = detectReps(set)
  expect(reps).toEqual([
    { start: 1, bottom: 4, end: 7 },
    { start: 10, bottom: 13, end: 16 },
  ])
  expect(keyFrames(set, reps[0]!)).toEqual([1, 2, 4, 5, 7])
  expect([1, 2, 4, 5, 7].map((i) => phaseAt(set, reps, i))).toEqual([
    'Standing',
    'Descent',
    'Bottom',
    'Ascent',
    'Standing',
  ])
})
it('rejects incomplete, noisy or interrupted bends', () => {
  for (const angles of [
    squat.slice(2),
    squat.slice(0, 6),
    [170, 170, 90, 170, 170],
    [170, 140, 100, null, null, null, 100, 140, 170],
  ]) {
    expect(detectReps(frames(angles))).toEqual([])
  }
  expect(phaseAt(frames([null]), [], 0)).toBe('Tracking lost')
})
it('uses the selected side and suppresses unreliable measurements', () => {
  const keypoints = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }))
  ;[11, 23, 25, 27].forEach((j, i) => {
    keypoints[j] = { x: i === 3 ? 1 : 0, y: Math.min(i, 2), visibility: 1 }
  })
  const pose = { keypoints, model: 'test' }
  expect(measure([pose], 'L')).toMatchObject({ hip: 180, knee: 90 })
  expect(measure([pose], 'R')).toBeNull()
  expect(measure([pose, pose], 'L')).toBeNull()
})

it('preserves a brief return to standing between two bends', () => {
  const set = frames([170, 140, 120, 100, 110, 130, 151, 156, 151, 125, 90, 110, 140, 160, 170])
  expect(detectReps(set)).toEqual([
    { start: 0, bottom: 3, end: 7 },
    { start: 7, bottom: 10, end: 13 },
  ])
})
