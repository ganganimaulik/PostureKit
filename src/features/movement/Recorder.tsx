import { useState, useRef, useEffect } from 'react'
import type { Side } from '@/core'
import { Button } from '@/components/ui/button'
import { userMessage } from '@/data'
import { useCamera, CAMERA_ERRORS, hasCameraFrame } from '../capture/use-camera'
import { analyseMovement, frameCanvas, interval, jpeg, limit, type Sample } from './process'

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
  const session = useRef<{ stop: boolean; controller: AbortController } | null>(null)
  useEffect(() => {
    if (video.current) video.current.srcObject = stream
  }, [stream])
  useEffect(
    () => () => {
      if (session.current) session.current.controller.abort()
    },
    [],
  )

  async function record() {
    const source = video.current
    if (!source || !stream || !camera.ready) return
    const job = { stop: false, controller: new AbortController() }
    session.current = job
    setStage('recording')
    setError('')
    setProgress('0.0 s')
    const canvas = frameCanvas(source)
    const samples: Sample[] = []
    try {
      const ctx = canvas.getContext('2d')!
      const start = performance.now()
      while (!job.stop && !job.controller.signal.aborted) {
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
      if (job.controller.signal.aborted) return
      if (samples.length < 2) throw new Error('Recording too short. Try again.')
      setStage('processing')
      const id = await analyseMovement({
        patientId,
        side,
        canvas,
        samples,
        signal: job.controller.signal,
        setProgress,
        onSaving: () => setStage('saving'),
      })
      if (!job.controller.signal.aborted) onClose(id)
    } catch (cause) {
      if (job.controller.signal.aborted) return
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
              if (session.current) session.current.controller.abort()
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
