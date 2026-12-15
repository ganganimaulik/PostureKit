import type { Side } from '@/core'
import { guardStorage, movementsRepo, type MovementFrame } from '@/data'
import { loadPoseEstimator } from '@/pose'
import { measure } from './analysis'

export const limit = 30000
export const interval = 1000 / 15
export type Sample = { ms: number; image: Blob }

export function jpeg(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Frame encoding failed.'))),
      'image/jpeg',
      0.82,
    ),
  )
}

export function frameCanvas(source: HTMLVideoElement) {
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 800 / Math.max(source.videoWidth, source.videoHeight))
  canvas.width = Math.round(source.videoWidth * scale)
  canvas.height = Math.round(source.videoHeight * scale)
  return canvas
}

export async function analyseMovement({
  patientId,
  side,
  canvas,
  samples,
  signal,
  setProgress,
  onSaving,
}: {
  patientId: string
  side: Side
  canvas: HTMLCanvasElement
  samples: Sample[]
  signal: AbortSignal
  setProgress: (text: string) => void
  onSaving: () => void
}) {
  setProgress('Loading pose model…')
  const estimator = await loadPoseEstimator()
  const frames: MovementFrame[] = []
  let endByte = 0
  for (const { ms, image } of samples) {
    signal.throwIfAborted()
    const bitmap = await createImageBitmap(image)
    try {
      const poses = await estimator.detectImage(bitmap, {
        movementMs: ms,
        view: side === 'L' ? 'squat_left' : 'squat_right',
      })
      endByte += image.size
      frames.push({ ms, endByte, pose: measure(poses, side) })
    } finally {
      bitmap.close()
    }
    setProgress(`Analysing frame ${frames.length} of ${samples.length}…`)
  }
  signal.throwIfAborted()
  onSaving()
  setProgress('Saving on this device…')
  return guardStorage(() =>
    movementsRepo.save({
      patientId,
      side,
      model: estimator.model,
      width: canvas.width,
      height: canvas.height,
      media: new Blob(
        samples.map((s) => s.image),
        { type: 'video/x-motion-jpeg' },
      ),
      frames,
    }),
  )
}
