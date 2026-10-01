import { describe, expect, it } from 'vitest'
import { landmark } from '../test-helpers'
import { guidedSteps } from './completion'
import { plumbBaseX, plumbLine, plumbOffsetThrough } from './plumb'

const SIZE = { width: 1000, height: 2000 }

describe('plumb line', () => {
  const ankles = [landmark('ANK_R', 450, 1900), landmark('ANK_L', 570, 1900)]

  it('runs through the midpoint of the view’s plumb landmarks, plus the offset', () => {
    expect(plumbBaseX('anterior', ankles, SIZE, 0)).toBeCloseTo(10, 9)
    const line = plumbLine('anterior', ankles, SIZE, { rollCorrectionDeg: 0, plumbOffsetPx: 20 })
    expect(line?.from.x).toBeCloseTo(530, 9)
    expect(line?.to.x).toBeCloseTo(530, 9)
    expect(line!.from.y).toBeGreaterThan(2000)
    expect(line!.to.y).toBeLessThan(0)
  })

  it('side views use the lateral malleolus', () => {
    expect(plumbBaseX('lateral_left', [landmark('LM', 640, 1850)], SIZE, 0)).toBeCloseTo(140, 9)
  })

  it('is absent when the view has none or its landmarks are missing', () => {
    expect(plumbBaseX('sit_right', [landmark('LM', 640, 1850)], SIZE, 0)).toBeNull()
    expect(plumbBaseX('anterior', ankles.slice(0, 1), SIZE, 0)).toBeNull()
    expect(plumbLine('posterior_feet', [], SIZE, { rollCorrectionDeg: 0 })).toBeNull()
    expect(plumbOffsetThrough('posterior', [], SIZE, 0, { x: 1, y: 1 })).toBeNull()
  })

  it('gives the offset that moves the line through a point', () => {
    expect(plumbOffsetThrough('anterior', ankles, SIZE, 0, { x: 600, y: 50 })).toBeCloseTo(90, 9)
    // With a roll correction the line stays vertical in the level frame.
    const offset = plumbOffsetThrough('anterior', ankles, SIZE, 3, { x: 600, y: 50 })!
    const line = plumbLine('anterior', ankles, SIZE, {
      rollCorrectionDeg: 3,
      plumbOffsetPx: offset,
    })!
    const t = (50 - line.from.y) / (line.to.y - line.from.y)
    expect(line.from.x + t * (line.to.x - line.from.x)).toBeCloseTo(600, 6)
  })
})

describe('guidedSteps', () => {
  it('lists required landmarks that are estimated and unconfirmed, or missing', () => {
    const estimated = {
      ...landmark('ASIS_R', 1, 1),
      source: 'estimated' as const,
      confirmed: false,
    }
    const confirmedEstimate = { ...landmark('ASIS_L', 1, 1), source: 'estimated' as const }
    const ai = { ...landmark('EAR_R', 1, 1), source: 'ai' as const, confirmed: false }
    const steps = guidedSteps('anterior', [
      estimated,
      confirmedEstimate,
      ai,
      landmark('EAR_L', 1, 1),
    ])
    expect(steps.map((s) => s.id)).toEqual([
      'ACR_R',
      'ACR_L',
      'ASIS_R',
      'PAT_R',
      'PAT_L',
      'TT_R',
      'TT_L',
      'ANK_R',
      'ANK_L',
    ])
  })

  it('skips optional landmarks', () => {
    expect(guidedSteps('lateral_right', []).map((s) => s.id)).not.toContain('ASIS_S')
  })
})
