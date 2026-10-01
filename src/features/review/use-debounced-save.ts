import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'

/** Wait after typing before saving review text. */
export const REVIEW_SAVE_DELAY_MS = 800

/**
 * Saves patches `delay` ms after the last change, merged into one write; pending changes are
 * written when the component unmounts. `cancel` drops them (finalize writes everything itself).
 */
export function useDebouncedSave<T extends object>(
  save: (patch: T) => Promise<void>,
  onError: (error: unknown) => void,
  delay = REVIEW_SAVE_DELAY_MS,
) {
  const pending = useRef<T | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const callbacks = useRef({ save, onError })
  useLayoutEffect(() => {
    callbacks.current = { save, onError }
  })

  const flush = useCallback(() => {
    clearTimeout(timer.current)
    const patch = pending.current
    pending.current = null
    if (patch) callbacks.current.save(patch).catch(callbacks.current.onError)
  }, [])

  const schedule = useCallback(
    (patch: T) => {
      pending.current = { ...pending.current, ...patch }
      clearTimeout(timer.current)
      timer.current = setTimeout(flush, delay)
    },
    [flush, delay],
  )

  const cancel = useCallback(() => {
    clearTimeout(timer.current)
    pending.current = null
  }, [])

  useEffect(() => flush, [flush])

  return { schedule, flush, cancel }
}
