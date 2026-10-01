import { afterEach, describe, expect, it } from 'vitest'
import { describePoseStatus, loadPoseEstimator, resetPoseEstimator } from './estimator'
import { FakePoseEstimator } from './fake'
import { largestFirst, poseArea, toRawPoses } from './poses'

afterEach(resetPoseEstimator)

describe('loadPoseEstimator', () => {
  it('uses the fake estimator in tests and shares one instance', async () => {
    const first = await loadPoseEstimator()
    expect(first).toBeInstanceOf(FakePoseEstimator)
    expect(await loadPoseEstimator()).toBe(first)
    expect(first.model).toBe('fake-1')
  })

  it('the fake scales fixture keypoints and finds nobody in the heel close-up', async () => {
    const estimator = await loadPoseEstimator()
    const canvas = { width: 1000, height: 2000 } as HTMLCanvasElement
    const [front] = await estimator.detectImage(canvas, { view: 'anterior' })
    expect(front?.keypoints).toHaveLength(33)
    expect(front?.keypoints[0]).toEqual({ x: 500, y: 270, visibility: 0.95 })
    expect(await estimator.detectImage(canvas, { view: 'posterior_feet' })).toEqual([])
    estimator.dispose()
  })
})

describe('describePoseStatus', () => {
  it('describes each loading stage', () => {
    expect(describePoseStatus({ state: 'idle' })).toBe('Pose model not loaded yet.')
    expect(describePoseStatus({ state: 'loading' })).toBe('Loading the pose model…')
    expect(
      describePoseStatus({ state: 'loading', progress: { stage: 'model', loaded: 15, total: 30 } }),
    ).toBe('Downloading the pose model… 50 %')
    expect(describePoseStatus({ state: 'loading', progress: { stage: 'runtime' } })).toBe(
      'Starting the pose model…',
    )
    expect(describePoseStatus({ state: 'ready' })).toBe('Pose model ready.')
    expect(describePoseStatus({ state: 'error', message: 'Offline' })).toBe('Offline')
  })
})

describe('poses', () => {
  it('converts normalised landmarks to px, largest person first', () => {
    const small = [
      { x: 0.4, y: 0.4, visibility: 0.9 },
      { x: 0.5, y: 0.5 },
    ]
    const big = [
      { x: 0.1, y: 0.1, visibility: 0.8 },
      { x: 0.9, y: 0.9, visibility: 0.7 },
    ]
    const poses = toRawPoses([small, big], { width: 1000, height: 500 }, 'm')
    expect(poses[0]?.keypoints[1]).toEqual({ x: 900, y: 450, visibility: 0.7 })
    expect(poses[1]?.keypoints[1]).toEqual({ x: 500, y: 250, visibility: 0 })
    expect(poseArea({ model: 'm', keypoints: [] })).toBe(0)
    expect(largestFirst([])).toEqual([])
  })
})
