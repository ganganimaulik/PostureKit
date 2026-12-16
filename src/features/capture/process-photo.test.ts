import { beforeEach, expect, it, vi } from 'vitest'
import { viewsRepo } from '@/data'
import { normalizePhoto } from '@/lib/image'
import { loadPoseEstimator } from '@/pose'
import { FakePoseEstimator } from '@/pose/fake'
import { NO_AI_WARNING, processPhoto, UnconfirmedViewError } from './process-photo'

vi.mock('@/data', () => ({ viewsRepo: { saveCapture: vi.fn<typeof viewsRepo.saveCapture>() } }))
vi.mock('@/lib/image', () => ({ normalizePhoto: vi.fn<typeof normalizePhoto>() }))
vi.mock('@/pose', async (original) => ({
  ...(await original<typeof import('@/pose')>()),
  loadPoseEstimator: vi.fn<typeof loadPoseEstimator>(),
}))

const canvas = { width: 600, height: 900 } as HTMLCanvasElement
const capture = {
  assessmentId: 'test',
  source: canvas,
  view: 'anterior',
  verifyAutoView: true,
} as const

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(normalizePhoto).mockResolvedValue({ ...canvas, canvas, blob: new Blob() })
  vi.mocked(loadPoseEstimator).mockResolvedValue(new FakePoseEstimator())
})

it('rejects a turn after the front preview and saves only the matching retry', async () => {
  const model = await loadPoseEstimator()
  const back = await model.detectImage(canvas, { view: 'posterior' })
  const detect = vi.spyOn(model, 'detectImage').mockResolvedValueOnce(back)
  await expect(processPhoto(capture)).rejects.toThrow(UnconfirmedViewError)
  expect(viewsRepo.saveCapture).not.toHaveBeenCalled()

  await processPhoto(capture)
  expect(detect).toHaveBeenCalledTimes(2)
  expect(viewsRepo.saveCapture).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ view: 'anterior' }),
  )
})

it('rejects an unrecognized frame in automatic mode', async () => {
  vi.spyOn(await loadPoseEstimator(), 'detectImage').mockResolvedValue([])
  await expect(processPhoto(capture)).rejects.toThrow(UnconfirmedViewError)
  expect(viewsRepo.saveCapture).not.toHaveBeenCalled()
})

it('allows template fallback only for a manually assigned view when inference fails', async () => {
  vi.mocked(loadPoseEstimator).mockRejectedValue(new Error('offline'))
  await expect(processPhoto(capture)).rejects.toThrow(UnconfirmedViewError)
  expect(viewsRepo.saveCapture).not.toHaveBeenCalled()
  const result = await processPhoto({ ...capture, verifyAutoView: false })
  expect(result.warnings).toEqual([NO_AI_WARNING])
  expect(viewsRepo.saveCapture).toHaveBeenCalledOnce()
})
