import { useEffect, useState } from 'react'
import { tiltFromOrientation, type Tilt } from './tilt'

type PermissionRequest = () => Promise<'granted' | 'denied'>

const permissionRequest = (): PermissionRequest | undefined =>
  typeof DeviceOrientationEvent === 'undefined'
    ? undefined
    : (DeviceOrientationEvent as unknown as { requestPermission?: PermissionRequest })
        .requestPermission

const screenAngle = (): number =>
  screen.orientation?.angle ?? (typeof window.orientation === 'number' ? window.orientation : 0)

/**
 * Live device tilt on touch devices (docs/SPEC.md §6). iOS needs permission, which can only be
 * requested from a user gesture: call `requestPermission` from a click handler.
 */
export function useTilt(enabled: boolean) {
  const supported =
    typeof window !== 'undefined' &&
    'DeviceOrientationEvent' in window &&
    navigator.maxTouchPoints > 0
  const needsPermission = supported && permissionRequest() !== undefined
  const [granted, setGranted] = useState(!needsPermission)
  const [tilt, setTilt] = useState<Tilt | null>(null)

  useEffect(() => {
    if (!enabled || !supported || !granted) return
    let frame = 0
    let latest: DeviceOrientationEvent | null = null
    const onOrientation = (event: DeviceOrientationEvent) => {
      latest = event
      if (frame) return
      // At most one update per animation frame.
      frame = requestAnimationFrame(() => {
        frame = 0
        if (latest?.beta == null || latest.gamma == null) return
        setTilt(tiltFromOrientation(latest.beta, latest.gamma, screenAngle()))
      })
    }
    window.addEventListener('deviceorientation', onOrientation)
    return () => {
      window.removeEventListener('deviceorientation', onOrientation)
      cancelAnimationFrame(frame)
    }
  }, [enabled, supported, granted])

  const requestPermission = async () => {
    const request = permissionRequest()
    setGranted(request ? (await request().catch(() => 'denied')) === 'granted' : true)
  }

  return { supported, needsPermission: needsPermission && !granted, requestPermission, tilt }
}
