import { useState } from 'react'
import { DEFAULT_OVERLAYS, type OverlaySettings } from './tools'

// Remembered per device (a display preference, so not in IndexedDB or backups).
const KEY = 'posturekit.editor-overlays'

function load(): OverlaySettings {
  try {
    const stored: unknown = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null')
    if (typeof stored !== 'object' || stored === null) return DEFAULT_OVERLAYS
    const next = { ...DEFAULT_OVERLAYS }
    for (const key of Object.keys(DEFAULT_OVERLAYS) as (keyof OverlaySettings)[]) {
      const value = (stored as Record<string, unknown>)[key]
      if (typeof value === 'boolean') next[key] = value
    }
    return next
  } catch {
    return DEFAULT_OVERLAYS
  }
}

/** The editor's overlay toggles (grid, plumb line, measurements, references, labels). */
export function useOverlaySettings(): [OverlaySettings, (patch: Partial<OverlaySettings>) => void] {
  const [settings, setSettings] = useState(load)
  const update = (patch: Partial<OverlaySettings>) =>
    setSettings((current) => {
      const next = { ...current, ...patch }
      try {
        globalThis.localStorage?.setItem(KEY, JSON.stringify(next))
      } catch {
        // Not remembered; the toggles still work.
      }
      return next
    })
  return [settings, update]
}
