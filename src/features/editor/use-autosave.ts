import { useEffect, useEffectEvent, useState } from 'react'
import type { EditorSnapshot, EditorStore } from './store'

/** docs/SPEC.md §9: save after 1 s without changes. */
export const AUTOSAVE_DELAY_MS = 1000

export type SaveState = 'saved' | 'saving' | 'error'

/**
 * Saves the editor's landmarks and calibration 1 s after the last change, and straight away
 * when the editor closes or the page is hidden. "Saving…" covers the wait and the write.
 */
export function useAutosave(
  store: EditorStore,
  save: (snapshot: EditorSnapshot) => Promise<void>,
  onError: (error: unknown) => void,
  delayMs = AUTOSAVE_DELAY_MS,
): SaveState {
  const [state, setState] = useState<SaveState>('saved')
  const write = useEffectEvent(save)
  const fail = useEffectEvent(onError)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let savedRevision = store.getState().revision

    const flush = async () => {
      clearTimeout(timer)
      timer = undefined
      const { revision, landmarks, calibration } = store.getState()
      if (revision === savedRevision) return
      savedRevision = revision
      setState('saving')
      try {
        await write({ landmarks, calibration })
        if (store.getState().revision === revision) setState('saved')
      } catch (error) {
        savedRevision = -1
        setState('error')
        fail(error)
      }
    }

    const unsubscribe = store.subscribe((next, previous) => {
      if (next.revision === previous.revision) return
      setState('saving')
      clearTimeout(timer)
      timer = setTimeout(() => void flush(), delayMs)
    })
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') void flush()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', onVisibility)
      void flush()
    }
  }, [store, delayMs])

  return state
}
