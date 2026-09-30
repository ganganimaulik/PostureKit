import { useCallback, useSyncExternalStore } from 'react'

/** Desktop layout starts at 1280 px (docs/SPEC.md §5, Tailwind's `xl`). Phone is < 768 px (`md`). */
export const DESKTOP_QUERY = '(min-width: 1280px)'

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    [query],
  )
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  )
}
