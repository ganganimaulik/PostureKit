// Setup for the `app` Vitest project (jsdom). The `core` project runs in plain Node without it.
import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
})

// jsdom has no matchMedia. Evaluate min-/max-width queries against window.innerWidth
// (jsdom defaults to 1024 px, a tablet); tests can resize with window.innerWidth.
function matches(query: string): boolean {
  const width = window.innerWidth
  return [...query.matchAll(/\((min|max)-width:\s*(\d+(?:\.\d+)?)px\)/g)].every(([, kind, px]) =>
    kind === 'min' ? width >= Number(px) : width <= Number(px),
  )
}

window.matchMedia = (query: string): MediaQueryList => ({
  media: query,
  get matches() {
    return matches(query)
  },
  onchange: null,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
  dispatchEvent: () => false,
})
