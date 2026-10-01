import { describe, expect, it } from 'vitest'
import {
  centreOn,
  fitViewport,
  MAX_SCALE,
  scaleLimits,
  toImage,
  toScreen,
  zoomAt,
} from './viewport'

const CONTAINER = { width: 824, height: 1024 }
const IMAGE = { width: 1600, height: 2400 }

describe('viewport', () => {
  it('fits the whole photo, centred', () => {
    const fit = fitViewport(CONTAINER, IMAGE)
    expect(fit.scale).toBeCloseTo(1000 / 2400, 9)
    expect(fit.y).toBeCloseTo(12, 9)
    expect(fit.x).toBeCloseTo((824 - 1600 * fit.scale) / 2, 9)
  })

  it('zooms about the pointer, within limits', () => {
    const fit = fitViewport(CONTAINER, IMAGE)
    const limits = scaleLimits(CONTAINER, IMAGE)
    const at = { x: 300, y: 400 }
    const before = toImage(fit, at)
    const zoomed = zoomAt(fit, 2, at, limits)
    expect(zoomed.scale).toBeCloseTo(fit.scale * 2, 9)
    const after = toImage(zoomed, at)
    expect(after.x).toBeCloseTo(before.x, 9)
    expect(after.y).toBeCloseTo(before.y, 9)
    expect(zoomAt(fit, 1000, at, limits).scale).toBe(MAX_SCALE)
    expect(zoomAt(fit, 0.001, at, limits).scale).toBeCloseTo(fit.scale / 2, 9)
  })

  it('converts between screen and image px', () => {
    const viewport = { scale: 2, x: -100, y: 50 }
    expect(toScreen(viewport, { x: 100, y: 25 })).toEqual({ x: 100, y: 100 })
    expect(toImage(viewport, { x: 100, y: 100 })).toEqual({ x: 100, y: 25 })
  })

  it('centres an image point', () => {
    const viewport = centreOn(CONTAINER, { x: 800, y: 600 }, 2)
    expect(toScreen(viewport, { x: 800, y: 600 })).toEqual({ x: 412, y: 512 })
  })
})
