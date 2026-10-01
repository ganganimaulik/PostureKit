import { describe, expect, it } from 'vitest'
import { isTilted, tiltFromOrientation } from './tilt'

describe('tiltFromOrientation', () => {
  it('reads level for an upright device in portrait', () => {
    const tilt = tiltFromOrientation(90, 0)
    expect(tilt.roll).toBeCloseTo(0, 9)
    expect(tilt.pitch).toBeCloseTo(0, 9)
    expect(isTilted(tilt)).toBe(false)
  })

  it('reads pitch when the device leans back', () => {
    const tilt = tiltFromOrientation(80, 0)
    expect(tilt.pitch).toBeCloseTo(10, 6)
    expect(tilt.roll).toBeCloseTo(0, 9)
    expect(isTilted(tilt)).toBe(true)
  })

  it('reads roll for an upright device turned in the screen plane, despite gimbal lock', () => {
    // Upright and rolled 3°: β = 87°, γ = 90° gives up = (−sin 3°, cos 3°, 0).
    const tilt = tiltFromOrientation(87, 90)
    expect(tilt.roll).toBeCloseTo(-3, 6)
    expect(tilt.pitch).toBeCloseTo(0, 6)
    expect(isTilted(tilt)).toBe(true)
    expect(isTilted(tiltFromOrientation(88.5, 90))).toBe(false)
  })

  it('adjusts roll for the screen orientation', () => {
    // Landscape, device +x pointing up: β = 0°, γ = −90°.
    const landscape = tiltFromOrientation(0, -90, 90)
    expect(landscape.roll).toBeCloseTo(0, 6)
    expect(landscape.pitch).toBeCloseTo(0, 6)
    expect(tiltFromOrientation(0, -90, 0).roll).toBeCloseTo(90, 6)
    expect(tiltFromOrientation(90, 0, 270).roll).toBeCloseTo(90, 6)
  })

  it('reads a device lying flat as pitched 90°', () => {
    expect(tiltFromOrientation(0, 0).pitch).toBeCloseTo(90, 6)
  })
})
