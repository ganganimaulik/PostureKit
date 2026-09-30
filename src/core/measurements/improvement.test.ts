import { describe, expect, it } from 'vitest'
import { bilateralPairs, compareValues } from './improvement'
import { measurementById } from './registry'
import type { MeasurementResult } from './types'

const def = measurementById

describe('compareValues', () => {
  it('higher: an increase is better; changes under 1° are unchanged', () => {
    expect(compareValues(def('cva'), 45, 47)).toBe('improved')
    expect(compareValues(def('cva'), 45, 45.9)).toBe('unchanged')
    expect(compareValues(def('cva'), 45, 44)).toBe('worse') // exactly 1° counts
    expect(compareValues(def('cva'), 45.04, 44.06)).toBe('unchanged') // 45.0 → 44.1 as shown
  })

  it('lowerAbs: a smaller magnitude is better, whichever side it is on', () => {
    expect(compareValues(def('head_tilt'), 3, -1.5)).toBe('improved')
    expect(compareValues(def('head_tilt'), -0.8, 0.9)).toBe('unchanged')
    expect(compareValues(def('head_tilt'), 1, 2.5)).toBe('worse')
  })

  it('uses 0.5 cm for cm measurements', () => {
    expect(compareValues(def('plumb_sag_tragus'), 1, 1.4)).toBe('unchanged')
    expect(compareValues(def('plumb_sag_tragus'), 1, 1.5)).toBe('worse')
    expect(compareValues(def('plumb_sag_tragus'), -2, -1)).toBe('improved')
  })

  it('towardRange: closer to the normal range is better', () => {
    const range = { normalMin: 12, normalMax: 15 }
    expect(compareValues(def('q_angle'), 18, 16, range)).toBe('improved')
    expect(compareValues(def('q_angle'), 13, 14.5, range)).toBe('unchanged') // both in range
    expect(compareValues(def('q_angle'), 16, 16.5, range)).toBe('unchanged')
    expect(compareValues(def('q_angle'), 10, 8.9, range)).toBe('worse')
    expect(compareValues(def('calcaneal_vertical'), -2, 2, { normalMin: 3, normalMax: 9 })).toBe(
      'improved',
    )
    expect(compareValues(def('trunk_incline'), 40, 20, { normalMax: 30 })).toBe('improved')
  })

  it('is null without both values, or without a range for towardRange', () => {
    expect(compareValues(def('cva'), null, 50)).toBeNull()
    expect(compareValues(def('cva'), 50, null)).toBeNull()
    expect(compareValues(def('rearfoot'), 5, 2)).toBeNull()
    expect(compareValues(def('rearfoot'), 5, 2, { borderlineMax: 3 })).toBeNull()
  })
})

describe('bilateralPairs', () => {
  const r = (key: string, measurementId: string, side: 'R' | 'L' | null, value: number | null) =>
    ({ key, measurementId, side, view: 'anterior', value, missing: [] }) satisfies MeasurementResult

  it('pairs right and left results with R − L of the displayed values', () => {
    const pairs = bilateralPairs([
      r('head_tilt', 'head_tilt', null, 2),
      r('q_angle_r', 'q_angle', 'R', 16.04),
      r('q_angle_l', 'q_angle', 'L', 12.96),
      r('cva_r', 'cva', 'R', 50),
      r('cva_l', 'cva', 'L', null),
      r('rearfoot_r', 'rearfoot', 'R', 3),
    ])
    expect(pairs.map((p) => [p.measurementId, p.difference])).toEqual([
      ['q_angle', 3],
      ['cva', null],
    ])
    expect(pairs[0]?.right.key).toBe('q_angle_r')
    expect(pairs[0]?.left.key).toBe('q_angle_l')
  })
})
