// The service worker's update state (docs/SPEC.md §11), shared by the registration in main.tsx
// and the banner in the app shell. No virtual modules here, so tests can import it.

import { useSyncExternalStore } from 'react'

/** Switches to the waiting version and reloads. */
export type ApplyUpdate = () => Promise<void>

let applyUpdate: ApplyUpdate | null = null
const listeners = new Set<() => void>()

/** Called by the registration when a new version has installed and is waiting. */
export function setUpdate(next: ApplyUpdate | null): void {
  applyUpdate = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The way to switch to a new version, or null while there is none. */
export const useUpdate = (): ApplyUpdate | null =>
  useSyncExternalStore(
    subscribe,
    () => applyUpdate,
    () => null,
  )
