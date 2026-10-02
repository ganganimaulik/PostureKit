import { useLayoutEffect, useState } from 'react'

/**
 * The height that takes an element from where it starts on the page to the bottom of the
 * viewport, so the editor fits the screen without scrolling (never less than `min`). It follows
 * window resizes and content above it changing size, e.g. a dismissed banner. Returns a
 * callback ref for the element, so measuring starts whenever it mounts. The height is set before
 * the element's first paint, so what it holds is laid out once at that height.
 */
export function useFillHeight({ min = 420, gap = 16 }: { min?: number; gap?: number } = {}): [
  (element: HTMLElement | null) => void,
  number | null,
] {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const [height, setHeight] = useState<number | null>(null)

  useLayoutEffect(() => {
    if (!element) return
    const update = () => {
      const top = element.getBoundingClientRect().top + window.scrollY
      setHeight(Math.max(min, Math.round(window.innerHeight - top - gap)))
    }
    // Measure now: the observer's first report comes only after the browser's next layout, which
    // would lay the element out at its content's height first (the editor's canvas fitted the
    // photo to that, then re-fitted it a frame or two later).
    update()
    // Then follow the page's content resizing.
    const observer = new ResizeObserver(update)
    observer.observe(document.body)
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [element, min, gap])

  return [setElement, height]
}
