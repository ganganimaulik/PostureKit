import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import type { Side } from '@/core'
import { analyseMovement, frameCanvas, interval, jpeg, limit, type Sample } from './process'

const unreadable =
  'This browser could not read the video. Try an MP4 with H.264 video or a WebM file.'
const maxSeconds = limit / 1000

// Wait for a decoded frame at the requested time, independent of playback speed.
function seek(video: HTMLVideoElement, time: number, signal: AbortSignal) {
  signal.throwIfAborted()
  if (video.currentTime === time && !video.seeking && video.readyState >= 2)
    return Promise.resolve()
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(fail, 15000)
    function cleanup() {
      clearTimeout(timer)
      video.removeEventListener('seeked', done)
      video.removeEventListener('error', fail)
      signal.removeEventListener('abort', fail)
    }
    function done() {
      cleanup()
      if (video.readyState < 2) reject(new Error(unreadable))
      else resolve()
    }
    function fail() {
      cleanup()
      reject(new Error(unreadable))
    }
    video.addEventListener('seeked', done)
    video.addEventListener('error', fail)
    signal.addEventListener('abort', fail)
    video.currentTime = time
  })
}

export function VideoUpload({
  patientId,
  file,
  onClose,
}: {
  patientId: string
  file: File
  onClose: (id?: string) => void
}) {
  const video = useRef<HTMLVideoElement>(null)
  const job = useRef<AbortController | null>(null)
  const [duration, setDuration] = useState(0)
  const [start, setStart] = useState('0')
  const [end, setEnd] = useState('')
  const [side, setSide] = useState<Side>('L')
  const [error, setError] = useState('')
  const [progress, setProgress] = useState('')
  const [saving, setSaving] = useState(false)
  const busy = !!progress
  const length = Number(end) - Number(start)
  const valid =
    duration > 0 &&
    start !== '' &&
    end !== '' &&
    Number(start) >= 0 &&
    Number(end) <= duration &&
    length >= 0.5 &&
    length <= maxSeconds + 1e-8

  useEffect(() => {
    const source = video.current!
    const url = URL.createObjectURL(file)
    const timer = setTimeout(fail, 15000)
    function fail() {
      clearTimeout(timer)
      setDuration(0)
      setError(unreadable)
    }
    function loaded() {
      // Some WebM recorders omit duration metadata. Seeking past the end lets
      // the browser determine it before we offer a clip range.
      if (source.duration === Infinity) {
        source.addEventListener('seeked', resolved)
        source.currentTime = 1e9
      } else resolved()
    }
    function resolved() {
      source.removeEventListener('seeked', resolved)
      clearTimeout(timer)
      if (
        !source.videoWidth ||
        !source.videoHeight ||
        !Number.isFinite(source.duration) ||
        source.duration <= 0
      )
        return fail()
      source.currentTime = 0
      setDuration(source.duration)
      setEnd(String(Math.min(maxSeconds, Math.floor(source.duration * 1000) / 1000)))
    }
    source.addEventListener('loadedmetadata', loaded)
    source.addEventListener('error', fail)
    source.src = url
    return () => {
      job.current?.abort()
      clearTimeout(timer)
      source.removeEventListener('loadedmetadata', loaded)
      source.removeEventListener('seeked', resolved)
      source.removeEventListener('error', fail)
      source.removeAttribute('src')
      source.load()
      URL.revokeObjectURL(url)
    }
  }, [file])

  async function analyse() {
    const source = video.current
    if (!source || !valid || busy) return
    source.pause()
    const controller = new AbortController()
    job.current = controller
    const { signal } = controller
    setError('')
    setProgress('Reading video…')
    try {
      const canvas = frameCanvas(source)
      const ctx = canvas.getContext('2d')!
      const samples: Sample[] = []
      const count = Math.min(Math.ceil((length * 1000) / interval), Math.round(limit / interval))
      for (let i = 0; i < count; i++) {
        const ms = i * interval
        await seek(source, Number(start) + ms / 1000, signal)
        signal.throwIfAborted()
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
        samples.push({ ms, image: await jpeg(canvas) })
        setProgress(`Reading frame ${i + 1} of ${count}…`)
      }
      signal.throwIfAborted()
      const id = await analyseMovement({
        patientId,
        side,
        canvas,
        samples,
        signal,
        setProgress,
        onSaving: () => setSaving(true),
      })
      if (!signal.aborted) onClose(id)
    } catch (cause) {
      if (signal.aborted) return
      setProgress('')
      setSaving(false)
      setError(cause instanceof Error ? cause.message : unreadable)
    }
  }
  return (
    <section className="space-y-4 rounded-xl border bg-card p-4">
      <h2 className="font-semibold">Upload video</h2>
      <p className="break-all text-sm text-muted-foreground">
        {file.name}
        {duration > 0 && ` · ${duration.toFixed(2)} s`}
      </p>
      <video
        ref={video}
        className="max-h-[45vh] w-full rounded-lg bg-black"
        controls={!busy}
        playsInline
        muted
        preload="auto"
        aria-label="Video preview"
      />
      {duration > 0 && !busy && (
        <>
          <p className="text-sm">
            Select up to {maxSeconds} seconds showing one person in side view, standing before and
            after each squat. Only the selected frames are saved on this device, without audio.
          </p>
          <div className="flex flex-wrap items-end gap-4 text-sm">
            <label className="grid gap-1">
              Side facing camera
              <select
                className="rounded-md border p-2"
                value={side}
                onChange={(e) => setSide(e.target.value as Side)}
              >
                <option value="L">Left</option>
                <option value="R">Right</option>
              </select>
            </label>
            {(['Start', 'End'] as const).map((label) => {
              const first = label === 'Start'
              const update = first ? setStart : setEnd
              return (
                <div key={label} className="flex items-end gap-1">
                  <label className="grid gap-1">
                    {label} (s)
                    <input
                      className="w-24 rounded-md border p-2"
                      type="number"
                      min="0"
                      max={duration}
                      step="any"
                      value={first ? start : end}
                      onChange={(e) => update(e.target.value)}
                    />
                  </label>
                  <Button
                    variant="outline"
                    aria-label={`Set ${label.toLowerCase()} to preview time`}
                    onClick={() => {
                      const v = video.current!
                      v.pause()
                      update(String(Math.floor(v.currentTime * 1000) / 1000))
                    }}
                  >
                    Use playhead
                  </Button>
                </div>
              )
            })}
          </div>
          {!valid && (
            <p className="text-sm text-destructive">
              Choose a clip between 0.5 and {maxSeconds} seconds within the video.
            </p>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        {!busy && (
          <Button disabled={!valid} onClick={analyse}>
            Analyse video
          </Button>
        )}
        <span className="text-sm tabular-nums">
          {progress || (!duration && !error ? 'Loading preview…' : '')}
        </span>
        {!saving && (
          <Button
            variant="outline"
            onClick={() => {
              job.current?.abort()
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
