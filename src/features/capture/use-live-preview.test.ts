import { act, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { viewsFor, type ViewId } from '@/core'
import { FakePoseEstimator } from '@/pose/fake'
import { useLivePreview } from './use-live-preview'

vi.mock('./use-camera', () => ({ hasCameraFrame: () => true }))
vi.mock('@/lib/image', () => ({
  captureVideoFrame: (_video: unknown, _turns: number, canvas: HTMLCanvasElement) => {
    canvas.width = 600
    canvas.height = 900
  },
}))

it('tracks a patient independently of the suggested view and drops readings for unavailable views', async () => {
  vi.useFakeTimers()
  const fake = new FakePoseEstimator()
  let actual: ViewId = 'lateral_left'
  const detect = fake.detectImage.bind(fake)
  const spy = vi
    .spyOn(FakePoseEstimator.prototype, 'detectImage')
    .mockImplementation((src) => detect(src, { view: actual }))
  const queue = viewsFor('standing')
  const video = { current: document.createElement('video') }
  const stream = {} as MediaStream
  const { result, unmount } = renderHook(() =>
    useLivePreview(video, stream, 'anterior', 0, false, queue),
  )
  const advance = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms)
    })
  try {
    await advance(1250)
    expect(result.current.detected).toBe('lateral_left')
    expect(result.current.reading?.measurements.some((m) => m.key === 'body_lean')).toBe(true)
    actual = 'posterior'
    await advance(250)
    expect(result.current.detected).toBeUndefined()
    expect(result.current.reading?.measurements).toEqual([])
    await advance(1000)
    expect(result.current.detected).toBe('posterior')
    actual = 'sit_right'
    await advance(1250)
    expect(result.current.reading?.hint).toContain('View not pending')
    expect(result.current.reading?.measurements).toEqual([])
  } finally {
    unmount()
    spy.mockRestore()
    vi.useRealTimers()
  }
})
