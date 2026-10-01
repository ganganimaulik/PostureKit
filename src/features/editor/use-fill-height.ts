import { useLayoutEffect, useState } from 'react'

/**
 * The height that takes an element from where it starts on the page to the bottom of the
 * viewport, so the editor fits the screen without scrolling (never less than `min`). It follows
 * window resizes and content above it changing size, e.g. a dismissed banner. Returns a
 * callback ref for the element, so measuring starts whenever it mounts.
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
    // The observer reports once straight away, then whenever the page's content resizes.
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
