import { useEffect, useState } from 'react'

export type CameraError = 'insecure' | 'denied' | 'not-found' | 'unavailable'

export const CAMERA_ERRORS: Readonly<Record<CameraError, string>> = {
  insecure:
    'The camera needs a secure (https) connection or localhost. Upload a photo instead, or open the app over https.',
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

/**
 * A camera stream while `active` (docs/SPEC.md §6): the rear camera by default, or the chosen
 * device (USB webcams), asking for up to 2560 × 1440.
 */
export function useCamera(active: boolean, deviceId?: string) {
  const supported =
    typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function'
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [error, setError] = useState<CameraError | null>(null)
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
        const all = await navigator.mediaDevices.enumerateDevices()
        if (!cancelled) setDevices(all.filter((device) => device.kind === 'videoinput'))
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(classify(cause))
      })
    return () => {
      cancelled = true
      if (current) stopStream(current)
      // A stopped stream must not be shown when the camera opens again.
      setStream(null)
    }
  }, [active, deviceId, supported])

  return {
    stream: active ? stream : null,
    error: supported ? error : ('insecure' as const),
    devices,
  }
}
