import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useFillHeight } from './use-fill-height'

/** The hook's ResizeObserver callbacks: jsdom has no observer, and these report only on cue. */
let reports: (() => void)[] = []
const innerHeight = window.innerHeight

beforeEach(() => {
  reports = []
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        reports.push(callback)
      }
      observe() {}
      disconnect() {}
    },
  )
  window.innerHeight = 900
})

afterEach(() => {
  vi.unstubAllGlobals()
  window.innerHeight = innerHeight
})

/** An element whose top is `top` px down the page (jsdom has no layout). */
function placeAt(element: HTMLElement, top: number): HTMLElement {
  element.getBoundingClientRect = () => ({ top }) as DOMRect
  return element
}

describe('useFillHeight', () => {
  it('measures as soon as it has the element, without waiting for a resize report', () => {
    const { result } = renderHook(() => useFillHeight({ gap: 16 }))
    expect(result.current[1]).toBeNull()
    act(() => result.current[0](placeAt(document.createElement('div'), 300)))
    expect(result.current[1]).toBe(900 - 300 - 16)
  })

  it('follows the content above resizing, never below the minimum', () => {
    const { result } = renderHook(() => useFillHeight({ min: 420, gap: 16 }))
    const element = document.createElement('div')
    act(() => result.current[0](placeAt(element, 300)))
    placeAt(element, 400)
    act(() => reports.forEach((report) => report()))
    expect(result.current[1]).toBe(484)
    placeAt(element, 600)
    act(() => reports.forEach((report) => report()))
    expect(result.current[1]).toBe(420)
  })
})
