import { useState, useRef, useEffect } from 'react'
import type { Side } from '@/core'
import { Button } from '@/components/ui/button'
import { guardStorage, movementsRepo, userMessage, type MovementFrame } from '@/data'
import { loadPoseEstimator } from '@/pose'
import { useCamera, CAMERA_ERRORS, hasCameraFrame } from '../capture/use-camera'
import { measure } from './analysis'

const limit = 30000
const interval = 1000 / 15
type Sample = { ms: number; image: Blob }

function jpeg(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Frame encoding failed.'))),
      'image/jpeg',
      0.82,
    ),
  )
}

export function Recorder({
  patientId,
  onClose,
}: {
  patientId: string
  onClose: (id?: string) => void
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [device, setDevice] = useState('')
  const [side, setSide] = useState<Side>('L')
  const [stage, setStage] = useState<'ready' | 'recording' | 'processing' | 'saving'>('ready')
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const camera = useCamera(stage === 'ready' || stage === 'recording', video, device || undefined)
  const { stream } = camera
  const session = useRef<{ stop: boolean; cancel: boolean } | null>(null)
  useEffect(() => {
    if (video.current) video.current.srcObject = stream
  }, [stream])
  useEffect(
    () => () => {
      if (session.current) session.current.cancel = true
    },
    [],
  )

  async function record() {
    const source = video.current
    if (!source || !stream || !camera.ready) return
    const job = { stop: false, cancel: false }
    session.current = job
    setStage('recording')
    setError('')
    setProgress('0.0 s')
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 800 / Math.max(source.videoWidth, source.videoHeight))
    canvas.width = Math.round(source.videoWidth * scale)
    canvas.height = Math.round(source.videoHeight * scale)
    const samples: Sample[] = []
    try {
      const ctx = canvas.getContext('2d')!
      const start = performance.now()
      while (!job.stop && !job.cancel) {
        const ms = performance.now() - start
        if (ms >= limit) break
        if (!hasCameraFrame(source, stream))
          throw new Error('Camera interrupted. Reconnect and record again.')
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
        samples.push({ ms: samples.length ? ms : 0, image: await jpeg(canvas) })
        setProgress((ms / 1000).toFixed(1) + ' s / 30 s')
        await new Promise((resolve) =>
          setTimeout(resolve, Math.max(0, start + ms + interval - performance.now())),
        )
      }
      if (job.cancel) return
      if (samples.length < 2) throw new Error('Recording too short. Try again.')
      setStage('processing')
      setProgress('Loading pose model…')
      const estimator = await loadPoseEstimator()
      const frames: MovementFrame[] = []
      let endByte = 0
      for (const { ms, image } of samples) {
        if (job.cancel) return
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
      if (job.cancel) return
      setStage('saving')
      setProgress('Saving on this device…')
      const id = await guardStorage(() =>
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
      if (!job.cancel) onClose(id)
    } catch (cause) {
      if (job.cancel) return
      setError(cause instanceof Error ? cause.message : userMessage(cause))
      setStage('ready')
      setProgress('')
    }
  }
  return (
    <section className="space-y-4 rounded-xl border bg-card p-4">
      <h2 className="font-semibold">Record squats</h2>
      <p className="text-sm text-muted-foreground">
        Keep one person in side view, shoulder to feet visible. Stand still before and after each
        squat. Record up to 30 seconds without audio. Finishing saves this visit on this device.
      </p>
      {stage === 'ready' && (
        <div className="flex flex-wrap gap-4">
          <label>
            Side facing camera{' '}
            <select
              className="rounded-md border p-2"
              value={side}
              onChange={(e) => setSide(e.target.value as Side)}
            >
              <option value="L">Left</option>
              <option value="R">Right</option>
            </select>
          </label>
          {camera.devices.length > 1 && (
            <label>
              Camera{' '}
              <select
                className="max-w-56 rounded-md border p-2"
                value={device}
                onChange={(e) => setDevice(e.target.value)}
              >
                <option value="">Default</option>
                {camera.devices.map((d, i) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || i + 1}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      {(stage === 'ready' || stage === 'recording') && (
        <video
          className="max-h-[50vh] w-full rounded-lg bg-black"
          ref={video}
          autoPlay
          muted
          playsInline
          onPlaying={camera.onPlaying}
        />
      )}
      {camera.error && stage === 'ready' && (
        <p role="alert">
          {CAMERA_ERRORS[camera.error].split('.')[0]}.{' '}
          <Button variant="outline" onClick={camera.reconnect}>
            Reconnect
          </Button>
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        {stage === 'ready' && (
          <Button disabled={!camera.ready} onClick={record}>
            Start recording
          </Button>
        )}
        {stage === 'recording' && (
          <Button
            variant="destructive"
            onClick={() => {
              if (session.current) session.current.stop = true
            }}
          >
            Finish recording
          </Button>
        )}
        <span className="text-sm tabular-nums">{progress}</span>
        {stage !== 'saving' && (
          <Button
            variant="outline"
            onClick={() => {
              if (session.current) session.current.cancel = true
              onClose()
            }}
          >
            Cancel
          </Button>
        )}
      </div>
    </section>
  )
}
