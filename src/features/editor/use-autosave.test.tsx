import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Landmark } from '@/core'
import { createEditorStore, type EditorSnapshot } from './store'
import { AUTOSAVE_DELAY_MS, useAutosave } from './use-autosave'

const landmark: Landmark = { id: 'HH', x: 500, y: 600, source: 'ai', confirmed: false }

type Save = (snapshot: EditorSnapshot) => Promise<void>

const newStore = () =>
  createEditorStore({
    view: 'lateral_right',
    size: { width: 1000, height: 2000 },
    landmarks: [landmark],
    calibration: { rollCorrectionDeg: 0 },
  })

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('useAutosave', () => {
  it('saves 1 s after the last change, once, with the latest landmarks', async () => {
    const store = newStore()
    const save = vi.fn<Save>(async () => {})
    const { result } = renderHook(() => useAutosave(store, save, vi.fn<(error: unknown) => void>()))
    expect(result.current).toBe('saved')

    act(() => store.getState().move('HH', { x: 510, y: 600 }))
    expect(result.current).toBe('saving')
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS - 100))
    act(() => store.getState().move('HH', { x: 520, y: 600 }))
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS - 1))
    expect(save).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(save).toHaveBeenCalledOnce()
    expect(save.mock.calls[0]?.[0]).toMatchObject({ landmarks: [{ id: 'HH', x: 520 }] })
    expect(result.current).toBe('saved')
  })

  it('ignores changes that don’t touch the landmarks or calibration', async () => {
    const store = newStore()
    const save = vi.fn<Save>(async () => {})
    renderHook(() => useAutosave(store, save, vi.fn<(error: unknown) => void>()))
    act(() => store.getState().select('HH'))
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS * 2))
    expect(save).not.toHaveBeenCalled()
  })

  it('saves straight away when the editor closes or the page is hidden', async () => {
    const store = newStore()
    const save = vi.fn<Save>(async () => {})
    const { unmount } = renderHook(() =>
      useAutosave(store, save, vi.fn<(error: unknown) => void>()),
    )
    act(() => store.getState().nudge('HH', 1, 0))
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')))
    expect(save).toHaveBeenCalledOnce()
    visibility.mockRestore()

    act(() => store.getState().setCalibration({ pxPerCm: 9 }))
    await act(async () => unmount())
    expect(save).toHaveBeenCalledTimes(2)
  })

  it('reports a failed save and tries again on the next change', async () => {
    const store = newStore()
    const save = vi.fn<Save>(async () => {
      throw new Error('Storage is full.')
    })
    const onError = vi.fn<(error: unknown) => void>()
    const { result } = renderHook(() => useAutosave(store, save, onError))
    act(() => store.getState().nudge('HH', 1, 0))
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS))
    expect(result.current).toBe('error')
    expect(onError).toHaveBeenCalledOnce()
    save.mockResolvedValue(undefined)
    act(() => store.getState().move('HH', { x: 1, y: 1 }))
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS))
    expect(result.current).toBe('saved')
  })
})
