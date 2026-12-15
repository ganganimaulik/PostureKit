import { Camera, RotateCw, Timer, X } from 'lucide-react'
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { getView, type Focus, type ViewDefinition, type ViewId } from '@/core'
import { userMessage } from '@/data'
import { captureVideoFrame } from '@/lib/image'
import { cn } from '@/lib/utils'
import { prefersPortrait } from './guidance'
import { LivePanel, LiveSkeleton } from './LivePreview'
import { Silhouette } from './Silhouette'
import { isTilted, TILT_LIMITS } from './tilt'
import { CAMERA_ERRORS, hasCameraFrame, useCamera } from './use-camera'
import { useLivePreview } from './use-live-preview'
import { useTilt } from './use-tilt'

interface CameraDialogProps {
  view: ViewDefinition | null
  live?: {
    focus?: Focus
    queue: ViewDefinition[]
    manual?: ViewId
    select: (id?: ViewId) => void
    step: number
    total: number
    busy: string | null
    error?: string
  }
  onClose: () => void
  onCapture: (frame: HTMLCanvasElement, id: ViewId) => void
}

/**
 * Camera capture (docs/SPEC.md §6): live preview with a framing guide, camera picker, 90°
 * rotation for USB cameras mounted sideways, optional 3-second timer and, on touch devices with
 * a rear camera, a level indicator. The frame is captured at the track's native resolution.
 */
export function CameraDialog({ view: suggested, live, onClose, onCapture }: CameraDialogProps) {
  const open = suggested !== null
  const [deviceId, setDeviceId] = useState<string>()
  const video = useRef<HTMLVideoElement | null>(null)
  const { stream, error, devices, ready, onPlaying, reconnect } = useCamera(open, video, deviceId)
  const [aspect, setAspect] = useState(1)
  const [turns, setTurns] = useState(0)
  const [markers, setMarkers] = useState(false)
  const auto = live && !live.manual && !live.busy ? live.queue : undefined
  const preview = useLivePreview(
    video,
    ready && !live?.busy ? stream : null,
    live ? suggested?.id : undefined,
    turns,
    markers,
    auto,
  )
  const detected = auto?.find((d) => d.id === preview.detected)
  const view = detected ?? suggested
  const canCapture = !!view && (!auto || !!detected)
  const standingSide = !!live && view?.protocol === 'standing' && view.kind === 'side'
  const [timer, setTimer] = useState(false)
  // A timer belongs to one stream. Reconnecting must never resume an old countdown.
  const [pending, setCountdown] = useState<{ stream: MediaStream; seconds: number } | null>(null)
  const countdown = ready && pending?.stream === stream ? pending.seconds : null
  const rearCamera = stream?.getVideoTracks()[0]?.getSettings().facingMode === 'environment'
  const tilt = useTilt(open && rearCamera)

  // On tablets and phones a toast would sit over the shutter button.
  useEffect(() => {
    if (open) toast.dismiss()
  }, [open])

  // A callback ref, so the stream is attached whether the element or the stream arrives last.
  const attachVideo = useCallback(
    (node: HTMLVideoElement | null) => {
      video.current = node
      if (node && node.srcObject !== stream) node.srcObject = stream
    },
    [stream],
  )

  const capture = () => {
    // Recheck at shutter time, including timer expiry before disconnect events arrive.
    if (
      !canCapture ||
      !video.current ||
      !stream ||
      !ready ||
      live?.busy ||
      !hasCameraFrame(video.current, stream)
    )
      return
    try {
      onCapture(captureVideoFrame(video.current, turns), view.id)
    } catch (error) {
      toast.error(userMessage(error))
    }
  }
  // Reads the latest rotation and callback without restarting the countdown.
  const captureFromTimer = useEffectEvent(capture)

  useEffect(() => {
    if (countdown === null || !stream) return
    const id = setTimeout(() => {
      if (countdown <= 1) {
        setCountdown(null)
        captureFromTimer()
      } else {
        setCountdown({ stream, seconds: countdown - 1 })
      }
    }, 1000)
    return () => clearTimeout(id)
  }, [countdown, stream])

  const close = () => {
    setMarkers(false)
    setCountdown(null)
    onClose()
  }

  const level = tilt.tilt
  const tilted = level ? isTilted(level) : false
  const sideways = turns % 2 === 1

  const frameAspect = sideways ? 1 / aspect : aspect
  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent
        showCloseButton={false}
        className="top-0 left-0 flex h-svh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none bg-black p-0 text-white ring-0 sm:max-w-none"
      >
        <div className="flex items-start justify-between gap-3 p-3">
          <div>
            <DialogTitle className="text-base text-white">
              {live && (
                <span className="mr-2 text-teal-300">
                  Quick Live · {live.step} of {live.total}
                </span>
              )}
              {auto && !detected
                ? preview.detected
                  ? getView(preview.detected, 'combined').label
                  : 'Detecting position…'
                : view?.label + ' photo'}
            </DialogTitle>
            <DialogDescription className="text-white/75">
              {auto && !detected && <>Next suggested view · {view?.label} photo. </>}
              {view?.instruction}
              {view && prefersPortrait(view.kind, view.protocol) && ' Portrait framing works best.'}
            </DialogDescription>
            {live && (
              <select
                aria-label="Live position"
                value={live.manual ?? ''}
                disabled={countdown !== null || !!live.busy}
                onChange={(event) =>
                  live.select(live.queue.find((d) => d.id === event.target.value)?.id)
                }
                className="mt-2 h-9 max-w-full rounded-lg border border-white/30 bg-zinc-900 px-2 text-sm text-white"
              >
                <option value="">Auto-detect</option>
                <optgroup label="Manual override">
                  {live.queue.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </optgroup>
              </select>
            )}
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={close}
            aria-label="Close camera"
            className="text-white hover:bg-white/15 hover:text-white"
          >
            <X aria-hidden />
          </Button>
        </div>

        <div className="relative min-h-0 flex-1 overflow-hidden [container-type:size]">
          {error ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-4 text-center">
              <p role="alert">{CAMERA_ERRORS[error]}</p>
              {error !== 'insecure' && (
                <Button className="bg-white text-black hover:bg-white/90" onClick={reconnect}>
                  <RotateCw aria-hidden />
                  Reconnect camera
                </Button>
              )}
            </div>
          ) : (
            <video
              ref={attachVideo}
              onResize={({ currentTarget: node }) => {
                if (node.videoHeight && node.videoWidth)
                  setAspect(node.videoWidth / node.videoHeight)
              }}
              onPlaying={onPlaying}
              autoPlay
              playsInline
              muted
              aria-label="Camera preview"
              className="absolute top-1/2 left-1/2 max-w-none object-contain"
              style={{
                width: sideways ? '100cqh' : '100%',
                height: sideways ? '100cqw' : '100%',
                transform: `translate(-50%, -50%) rotate(${turns * 90}deg)`,
              }}
            />
          )}
          {live && preview.reading?.points && <LiveSkeleton reading={preview.reading} />}
          {view && !error && (!live || !preview.reading?.points) && (
            <div
              className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
              style={{
                width: `min(100%, ${100 * frameAspect}cqh)`,
                height: `min(100%, ${100 / frameAspect}cqw)`,
              }}
            >
              <Silhouette
                kind={view.kind}
                protocol={view.protocol}
                facing={view.defaultAnteriorSign ?? 1}
              />
            </div>
          )}
          {ready && countdown !== null && (
            <output className="absolute inset-0 grid place-items-center text-8xl font-semibold drop-shadow-lg">
              {countdown}
            </output>
          )}
          {level && (
            <output
              className={cn(
                'absolute top-3 left-1/2 -translate-x-1/2 rounded-full px-3 py-1 text-sm font-medium',
                tilted ? 'bg-amber-400 text-black' : 'bg-emerald-500 text-white',
              )}
            >
              {tilted
                ? `Tilted: roll ${level.roll.toFixed(1)}°, pitch ${level.pitch.toFixed(1)}° (keep within ${TILT_LIMITS.rollDeg}° and ${TILT_LIMITS.pitchDeg}°)`
                : 'Level'}
            </output>
          )}
        </div>

        {live && !error && (
          <LivePanel
            key={view?.id}
            reading={
              preview.reading && live.focus
                ? {
                    ...preview.reading,
                    measurements: preview.reading.measurements.filter((row) =>
                      live.focus?.keys.includes(row.key),
                    ),
                  }
                : preview.reading
            }
            message={live.busy ?? preview.message}
            markers={standingSide ? markers : undefined}
            toggleMarkers={() => setMarkers((m) => !m)}
          />
        )}
        {live?.error && (
          <p role="alert" className="px-3 text-sm text-amber-300">
            {live.error}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-center gap-2 p-3">
          {devices.length > 1 && (
            <select
              aria-label="Camera"
              disabled={countdown !== null || !!live?.busy}
              className="h-9 max-w-full rounded-lg border border-white/30 bg-black px-2 text-sm"
              value={deviceId ?? ''}
              onChange={(event) => setDeviceId(event.target.value || undefined)}
            >
              <option value="">Rear camera</option>
              {devices.map((device, index) => (
                <option key={device.deviceId} value={device.deviceId}>
                  {device.label || `Camera ${index + 1}`}
                </option>
              ))}
            </select>
          )}
          <Button
            variant="outline"
            disabled={countdown !== null || !!live?.busy}
            onClick={() => setTurns((t) => (t + 1) % 4)}
            className="border-white/30 bg-transparent text-white hover:bg-white/15 hover:text-white"
          >
            <RotateCw aria-hidden />
            Rotate 90°
          </Button>
          <Button
            variant="outline"
            aria-pressed={timer}
            onClick={() => setTimer((t) => !t)}
            className={cn(
              'border-white/30 bg-transparent text-white hover:bg-white/15 hover:text-white',
              timer && 'bg-white/20',
            )}
          >
            <Timer aria-hidden />3 s timer {timer ? 'on' : 'off'}
          </Button>
          {tilt.needsPermission && (
            <Button
              variant="outline"
              onClick={() => void tilt.requestPermission()}
              className="border-white/30 bg-transparent text-white hover:bg-white/15 hover:text-white"
            >
              Show level
            </Button>
          )}
          <Button
            size="lg"
            onClick={() => (timer && stream ? setCountdown({ stream, seconds: 3 }) : capture())}
            disabled={!canCapture || !ready || countdown !== null || !!live?.busy}
            className="h-12 rounded-full bg-white px-6 text-black hover:bg-white/90"
          >
            <Camera aria-hidden />
            {live
              ? live.busy
                ? 'Processing…'
                : live.step === live.total
                  ? 'Capture & finish'
                  : 'Capture & next'
              : 'Take photo'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
