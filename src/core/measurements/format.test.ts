import { describe, expect, it } from 'vitest'
import { directionOf, formatMagnitude, formatRange, formatValue, round1, withUnit } from './format'
import { measurementById } from './registry'

const def = measurementById

describe('round1', () => {
  it('rounds to one decimal and never returns -0', () => {
    expect(round1(2.862)).toBe(2.9)
    expect(round1(-2.0045)).toBe(-2)
    expect(Object.is(round1(-0.04), 0)).toBe(true)
    expect(round1(49.96)).toBe(50)
  })
})

describe('values', () => {
  it('level measurements show magnitude and the lower side', () => {
    expect(formatValue(def('head_tilt'), 2.862)).toBe('2.9° – right side lower')
    expect(formatValue(def('shoulder_level_post'), -1.24)).toBe('1.2° – left side lower')
    expect(formatValue(def('pelvic_level_ant'), 0.04)).toBe('0.0° – level')
  })

  it('directions follow the patient’s side and the stated signs', () => {
    expect(formatValue(def('trunk_shift_ant'), 2.5)).toBe('2.5° – to the left')
    expect(formatValue(def('spinal_alignment'), 2.5)).toBe('2.5° – to the right')
    expect(formatValue(def('rearfoot'), -9.462)).toBe('9.5° – inversion')
    expect(formatValue(def('knee_sagittal'), 5.725)).toBe('5.7° – hyperextension')
    expect(formatValue(def('plumb_sag_gt'), -1.26)).toBe('1.3 cm – posterior')
    expect(formatValue(def('viewing_angle'), 0)).toBe('0.0° – at eye level')
    expect(directionOf(def('knee_sagittal'), 0.01)).toBeNull()
  })

  it('measurements without direction words show the signed value', () => {
    expect(formatValue(def('cva'), 51.3402)).toBe('51.3°')
    expect(formatValue(def('viewing_distance'), 64.44)).toBe('64.4 cm')
    expect(formatMagnitude(def('cva'), -3.04)).toBe('-3.0°')
    expect(withUnit('2', 'cm')).toBe('2 cm')
  })
})

describe('formatRange', () => {
  it('formats one-sided, two-sided, symmetric and directional ranges', () => {
    expect(formatRange(def('cva'), { normalMin: 50, borderlineMin: 48 })).toBe('≥ 50°')
    expect(formatRange(def('q_angle'), { normalMin: 12, normalMax: 15 })).toBe('12–15°')
    expect(formatRange(def('head_tilt'), { normalMax: 2, borderlineMax: 4 })).toBe('≤ 2°')
    expect(formatRange(def('head_tilt'), { normalMin: 0.5, normalMax: 2 })).toBe('0.5–2°')
    expect(formatRange(def('calcaneal_vertical'), { normalMin: 3, normalMax: 9 })).toBe(
      '3–9° eversion',
    )
    expect(formatRange(def('calcaneal_vertical'), { normalMin: -9, normalMax: -3 })).toBe(
      '3–9° inversion',
    )
    expect(formatRange(def('knee_sagittal'), { normalMin: -5, normalMax: 5 })).toBe(
      '5° flexion to 5° hyperextension',
    )
    expect(formatRange(def('viewing_angle'), { normalMin: 15, normalMax: 20 })).toBe(
      '15–20° below eye level',
    )
    expect(formatRange(def('viewing_distance'), { normalMin: 50, normalMax: 100 })).toBe(
      '50–100 cm',
    )
    expect(formatRange(def('shoulder_angle'), { normalMin: -2.5, normalMax: 60 })).toBe(
      '-2.5 to 60°',
    )
  })

  it('is null without a range or normal bounds', () => {
    expect(formatRange(def('cva'), null)).toBeNull()
    expect(formatRange(def('cva'), { borderlineMin: 48 })).toBeNull()
  })
})
