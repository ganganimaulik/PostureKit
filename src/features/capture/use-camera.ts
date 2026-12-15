import { useEffect, useState, type RefObject } from 'react'

export type CameraError = 'insecure' | 'denied' | 'not-found' | 'unavailable' | 'disconnected'

export const CAMERA_ERRORS: Readonly<Record<CameraError, string>> = {
  insecure:
    'The camera needs a secure (https) connection or localhost. Upload a photo instead, or open the app over https.',
  disconnected: 'Camera disconnected or interrupted. Reconnect the camera to continue.',
  denied:
    'Camera access is blocked. Allow the camera in the browser’s site settings, or upload a photo instead.',
  'not-found': 'No camera was found. Connect one, or upload a photo instead.',
  unavailable:
    'The camera could not be started. Close other apps using it, or upload a photo instead.',
}

function classify(error: unknown): CameraError {
  const name = error instanceof Error ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'not-found'
  return 'unavailable'
}

export const stopStream = (stream: MediaStream) => {
  for (const track of stream.getTracks()) track.stop()
}

// A disconnected video can retain its dimensions and last frame.
export function hasCameraFrame(video: HTMLVideoElement, stream: MediaStream): boolean {
  const track = stream.getVideoTracks()[0]
  return (
    stream.active &&
    track?.readyState === 'live' &&
    track.enabled &&
    !track.muted &&
    video.srcObject === stream &&
    !video.paused &&
    !video.ended &&
    video.readyState >= 2 &&
    video.videoWidth > 0 &&
    video.videoHeight > 0
  )
}

/**
 * A camera stream while `active` (docs/SPEC.md §6): the rear camera by default, or the chosen
 * device (USB webcams), asking for up to 2560 × 1440.
 */
export function useCamera(
  active: boolean,
  video: RefObject<HTMLVideoElement | null>,
  deviceId?: string,
) {
  const supported =
    typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function'
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [error, setError] = useState<CameraError | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [playing, setPlaying] = useState<MediaStream | null>(null)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])

  useEffect(() => {
    if (!active || !supported) return
    let cancelled = false
    let current: MediaStream | null = null
    const size = { width: { ideal: 2560 }, height: { ideal: 1440 } }
    navigator.mediaDevices
      .getUserMedia({
        audio: false,
        video: deviceId
          ? { deviceId: { exact: deviceId }, ...size }
          : { facingMode: 'environment', ...size },
      })
      .then(async (next) => {
        if (cancelled) return stopStream(next)
        current = next
        setStream(next)
        setError(null)
        // Device labels are only available once permission is granted.
        // A device-list failure need not interrupt a running camera.
        const all = await navigator.mediaDevices.enumerateDevices().catch(() => [])
        if (!cancelled) setDevices(all.filter((device) => device.kind === 'videoinput'))
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(classify(cause))
      })
    return () => {
      cancelled = true
      setError(null)
      if (current) stopStream(current)
      // A stopped stream must not be shown when the camera opens again.
      setStream(null)
      setPlaying(null)
    }
  }, [active, deviceId, supported, attempt])

  const ready = active && !!stream && playing === stream && !error
  useEffect(() => {
    if (!active || !stream) return
    const track = stream.getVideoTracks()[0]
    const disconnect = () => {
      setError('disconnected')
      setStream(null)
      setPlaying(null)
      stopStream(stream)
    }
    const check = () => {
      if (
        !stream.active ||
        track?.readyState !== 'live' ||
        (ready && (!video.current || !hasCameraFrame(video.current, stream)))
      )
        disconnect()
    }
    track?.addEventListener('ended', disconnect)
    stream.addEventListener('inactive', disconnect)
    if (ready) track?.addEventListener('mute', disconnect)
    // Calling track.stop() need not dispatch an ended event.
    const timer = setInterval(check, 250)
    check()
    return () => {
      clearInterval(timer)
      track?.removeEventListener('ended', disconnect)
      stream.removeEventListener('inactive', disconnect)
      track?.removeEventListener('mute', disconnect)
    }
  }, [active, stream, ready, video])

  return {
    stream: active ? stream : null,
    error: supported ? error : ('insecure' as const),
    devices,
    ready,
    onPlaying: () => setPlaying(stream),
    reconnect: () => setAttempt((n) => n + 1),
  }
}
