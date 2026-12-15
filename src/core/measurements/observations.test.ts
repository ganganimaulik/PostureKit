import { describe, expect, it } from 'vitest'
import type { Sex, Side, ViewId } from '../types'
import { evaluateResults, type EvaluatedResult } from './evaluation'
import { generateObservations, observationFor } from './observations'
import type { MeasurementResult, ReferenceRange, SecondaryValue } from './types'

function result(
  measurementId: string,
  side: Side | null,
  view: ViewId,
  value: number | null,
  secondary?: SecondaryValue,
): MeasurementResult {
  return {
    key: side ? `${measurementId}_${side.toLowerCase()}` : measurementId,
    measurementId,
    side,
    view,
    value,
    missing: [],
    ...(secondary && { secondary }),
  }
}

const evaluate = (
  results: MeasurementResult[],
  sex: Sex = 'unspecified',
  overrides: ReferenceRange[] = [
    { measurementId: 'head_tilt', sex: 'any', normalMax: 2 },
    { measurementId: 'shoulder_level_ant', sex: 'any', normalMax: 2 },
    { measurementId: 'q_angle', sex: 'male', normalMin: 12, normalMax: 15 },
    { measurementId: 'knee_sagittal', sex: 'any', normalMin: -5, normalMax: 5 },
    { measurementId: 'calcaneal_vertical', sex: 'any', normalMin: 3, normalMax: 9 },
    { measurementId: 'trunk_shift_ant', sex: 'any', normalMax: 2 },
  ],
): EvaluatedResult[] => evaluateResults(results, { sex, overrides })

const sentence = (r: MeasurementResult, sex?: Sex, overrides?: ReferenceRange[]) =>
  observationFor(evaluate([r], sex, overrides)[0] as EvaluatedResult)

describe('observationFor', () => {
  it('describes a screening result and a clinic-defined shoulder limit', () => {
    expect(sentence(result('cva', 'R', 'lateral_right', 42.3))).toBe(
      'Below CVA screening threshold (right side view): CVA 42.3° (reference ≥ 50°).',
    )
    expect(sentence(result('shoulder_level_ant', null, 'anterior', 2.9))).toBe(
      'Shoulders (front view): right side lower by 2.9°.',
    )
  })

  it('adds the height difference when the view is calibrated', () => {
    expect(
      sentence(result('shoulder_level_ant', null, 'anterior', -2.9, { value: -1.24, unit: 'cm' })),
    ).toBe('Shoulders (front view): left side lower by 2.9° (1.2 cm).')
  })

  it('describes values with the side, view, direction and reference', () => {
    expect(sentence(result('q_angle', 'R', 'anterior', 19.2), 'male')).toBe(
      'Right Q angle (front view): 19.2° (reference 12–15°).',
    )
    expect(sentence(result('knee_sagittal', 'L', 'lateral_left', 7.2))).toBe(
      'Knee sagittal angle (left side view): 7.2° hyperextension (reference 5° flexion to 5° hyperextension).',
    )
    expect(sentence(result('calcaneal_vertical', 'L', 'posterior_feet', 1.5))).toBe(
      'Left calcaneal angle (heel close-up): 1.5° eversion (reference 3–9° eversion).',
    )
    expect(sentence(result('trunk_shift_ant', null, 'anterior', 2.5))).toBe(
      'Trunk shift (front view): 2.5° to the left (reference ≤ 2°).',
    )
    expect(sentence(result('sit_cva', 'L', 'sit_left', 44))).toBe(
      'Below CVA screening threshold (left side view): CVA 44.0° (reference ≥ 50°).',
    )
    expect(sentence(result('viewing_distance', 'R', 'sit_right', 40))).toBe(
      'Viewing distance (right side view): 40.0 cm (reference 50–100 cm).',
    )
  })

  it('uses clinic ranges, including an upper limit on CVA', () => {
    const overrides: ReferenceRange[] = [
      { measurementId: 'cva', sex: 'any', normalMin: 50, normalMax: 65 },
      { measurementId: 'rearfoot', sex: 'any', normalMin: 0, normalMax: 6 },
    ]
    expect(sentence(result('cva', 'R', 'lateral_right', 70), 'other', overrides)).toBe(
      'CVA (right side view): 70.0° (reference 50–65°).',
    )
    expect(sentence(result('rearfoot', 'R', 'posterior_feet', -2), 'other', overrides)).toBe(
      'Right rearfoot angle (heel close-up): 2.0° inversion (reference 0–6° eversion).',
    )
  })

  it('falls back to the value style for a level measurement flagged at 0.0°', () => {
    const overrides: ReferenceRange[] = [
      { measurementId: 'head_tilt', sex: 'any', normalMin: 1, normalMax: 2 },
    ]
    expect(sentence(result('head_tilt', null, 'anterior', 0.02), 'male', overrides)).toBe(
      'Head tilt (front view): 0.0° – level (reference 1–2°).',
    )
  })

  it('says nothing for normal, unrated or missing results', () => {
    expect(sentence(result('cva', 'R', 'lateral_right', 55))).toBeNull()
    expect(sentence(result('rearfoot', 'R', 'posterior_feet', 30))).toBeNull()
    expect(sentence(result('cva', 'R', 'lateral_right', null))).toBeNull()
  })
})

describe('generateObservations', () => {
  it('orders sentences head to foot, right before left', () => {
    const results = evaluate([
      result('calcaneal_vertical', 'L', 'posterior_feet', 15),
      result('cva', 'L', 'lateral_left', 40),
      result('knee_sagittal', 'R', 'lateral_right', 1), // normal
      result('calcaneal_vertical', 'R', 'posterior_feet', 14),
      result('cva', 'R', 'lateral_right', 49),
      result('head_tilt', null, 'anterior', -3),
    ])
    expect(generateObservations(results)).toEqual([
      'Head (front view): left side lower by 3.0°.',
      'Below CVA screening threshold (right side view): CVA 49.0° (reference ≥ 50°).',
      'Below CVA screening threshold (left side view): CVA 40.0° (reference ≥ 50°).',
      'Right calcaneal angle (heel close-up): 14.0° eversion (reference 3–9° eversion).',
      'Left calcaneal angle (heel close-up): 15.0° eversion (reference 3–9° eversion).',
    ])
    expect(generateObservations([])).toEqual([])
  })
})
