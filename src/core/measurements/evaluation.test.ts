import { describe, expect, it } from 'vitest'
import { DEFAULT_RANGES } from './defaults'
import { evaluateResults, rangeProblems, rate, resolveRange } from './evaluation'
import { getMeasurement, measurementById } from './registry'
import type { MeasurementResult, ReferenceRange } from './types'

const statusOf = (id: string, value: number | null) => {
  const def = measurementById(id)
  return rate(value, resolveRange(id, 'unspecified')?.range ?? null, def.symmetric)
}

describe('default ranges', () => {
  it('reference known measurements, and borderline bands enclose the normal range', () => {
    for (const range of DEFAULT_RANGES) {
      expect(getMeasurement(range.measurementId), range.measurementId).toBeDefined()
      expect(range.sourceNote.length).toBeGreaterThan(0)
      // Unset bounds are unbounded.
      const lo = range.borderlineMin ?? range.normalMin ?? -Infinity
      const hi = range.borderlineMax ?? range.normalMax ?? Infinity
      expect(lo, range.measurementId).toBeLessThanOrEqual(range.normalMin ?? -Infinity)
      expect(hi, range.measurementId).toBeGreaterThanOrEqual(range.normalMax ?? Infinity)
    }
  })

  it('has no default for clinic-defined measurements', () => {
    const clinicDefined = [
      'rearfoot',
      'shoulder_angle',
      'pelvic_tilt',
      'plumb_sag_tragus',
      'plumb_sag_hh',
      'plumb_sag_gt',
      'plumb_sag_lfe',
      'plumb_ant_head',
      'plumb_ant_shoulders',
      'plumb_ant_pelvis',
      'plumb_post_c7',
      'plumb_post_shoulders',
      'plumb_post_pelvis',
    ]
    for (const id of clinicDefined) {
      expect(
        DEFAULT_RANGES.some((r) => r.measurementId === id),
        id,
      ).toBe(false)
      expect(statusOf(id, 5)).toBe('unrated')
    }
  })

  it('marks exactly the cited ranges as validated', () => {
    const validated = DEFAULT_RANGES.filter((r) => r.validated).map(
      (r) => `${r.measurementId}:${r.sex}`,
    )
    expect(validated.sort()).toEqual(
      [
        'q_angle:male',
        'q_angle:female',
        'q_angle:any',
        'cva:any',
        'sit_cva:any',
        'trunk_thigh:any',
        'elbow_angle:any',
        'viewing_angle:any',
        'viewing_distance:any',
      ].sort(),
    )
  })
})

describe('resolveRange', () => {
  it('uses sex-specific defaults, and `any` for other and unspecified sex', () => {
    expect(resolveRange('q_angle', 'male')?.range).toMatchObject({ normalMin: 12, normalMax: 15 })
    expect(resolveRange('q_angle', 'female')?.range).toMatchObject({ normalMin: 13, normalMax: 18 })
    expect(resolveRange('q_angle', 'other')?.range).toMatchObject({ normalMin: 12, normalMax: 18 })
    expect(resolveRange('q_angle', 'unspecified')?.range.sex).toBe('any')
    expect(resolveRange('cva', 'female')?.range.sex).toBe('any')
    expect(resolveRange('cva', 'male')).toMatchObject({ origin: 'default', validated: true })
    expect(resolveRange('head_tilt', 'male')).toMatchObject({ origin: 'default', validated: false })
    expect(resolveRange('rearfoot', 'male')).toBeNull()
  })

  it('a clinic row replaces the default in its cell; sex-specific cells beat any', () => {
    const overrides: ReferenceRange[] = [
      { measurementId: 'q_angle', sex: 'male', normalMin: 10, normalMax: 16 },
      { measurementId: 'q_angle', sex: 'any', normalMin: 11, normalMax: 19, note: 'Clinic' },
      { measurementId: 'rearfoot', sex: 'any', normalMin: 0, normalMax: 6 },
    ]
    expect(resolveRange('q_angle', 'male', overrides)).toMatchObject({
      origin: 'clinic',
      validated: true,
      range: { normalMin: 10 },
    })
    // The female cell still has its default.
    expect(resolveRange('q_angle', 'female', overrides)?.range).toMatchObject({ normalMin: 13 })
    expect(resolveRange('q_angle', 'other', overrides)?.range).toMatchObject({
      normalMin: 11,
      note: 'Clinic',
    })
    expect(resolveRange('rearfoot', 'female', overrides)?.origin).toBe('clinic')
  })
})

describe('rate', () => {
  it('CVA: normal ≥ 50, borderline 48–50, abnormal < 48, on the displayed value', () => {
    expect(statusOf('cva', 50)).toBe('normal')
    expect(statusOf('cva', 49.96)).toBe('normal') // shows as 50.0°
    expect(statusOf('cva', 49.94)).toBe('borderline') // shows as 49.9°
    expect(statusOf('cva', 48)).toBe('borderline')
    expect(statusOf('cva', 47.9)).toBe('abnormal')
    expect(statusOf('cva', 75)).toBe('normal')
  })

  it('symmetric measurements rate abs(value)', () => {
    expect(statusOf('head_tilt', -2)).toBe('normal')
    expect(statusOf('head_tilt', -2.04)).toBe('normal')
    expect(statusOf('head_tilt', 3)).toBe('borderline')
    expect(statusOf('head_tilt', -4)).toBe('borderline')
    expect(statusOf('head_tilt', -4.1)).toBe('abnormal')
    expect(statusOf('trunk_shift_ant', 2.5)).toBe('abnormal') // no borderline band
    expect(statusOf('thigh_angle', -9.9)).toBe('normal')
    expect(statusOf('thigh_angle', 10.1)).toBe('abnormal')
  })

  it('signed ranges with borderline bands on one or both sides', () => {
    expect(statusOf('knee_sagittal', 5)).toBe('normal')
    expect(statusOf('knee_sagittal', 7)).toBe('borderline')
    expect(statusOf('knee_sagittal', -7)).toBe('borderline')
    expect(statusOf('knee_sagittal', 10.5)).toBe('abnormal')
    expect(statusOf('trunk_incline', -5)).toBe('borderline')
    expect(statusOf('trunk_incline', 31)).toBe('abnormal')
    expect(statusOf('calcaneal_vertical', 1)).toBe('borderline')
    expect(statusOf('calcaneal_vertical', -1)).toBe('abnormal')
    expect(statusOf('q_angle', 16)).toBe('normal') // any: 12–18
  })

  it('is unrated without a value, a range, or any normal bound', () => {
    expect(rate(null, { normalMin: 1 }, false)).toBe('unrated')
    expect(rate(3, null, false)).toBe('unrated')
    expect(rate(3, { borderlineMax: 5 }, false)).toBe('unrated')
  })
})

describe('evaluateResults', () => {
  it('attaches the range used and the status', () => {
    const results: MeasurementResult[] = [
      {
        key: 'q_angle_r',
        measurementId: 'q_angle',
        side: 'R',
        view: 'anterior',
        value: 16,
        missing: [],
      },
      {
        key: 'cva_l',
        measurementId: 'cva',
        side: 'L',
        view: 'lateral_left',
        value: null,
        reason: 'missing-view',
        missing: [],
      },
    ]
    const [q, cva] = evaluateResults(results, { sex: 'male' })
    expect(q).toMatchObject({
      status: 'abnormal',
      range: { origin: 'default', range: { sex: 'male' } },
    })
    expect(cva).toMatchObject({
      status: 'unrated',
      reason: 'missing-view',
      range: { range: { normalMin: 50 } },
    })
  })
})

describe('rangeProblems', () => {
  it('accepts normal and borderline limits that enclose each other', () => {
    expect(rangeProblems({ normalMin: 50, borderlineMin: 48 }, false)).toEqual([])
    expect(rangeProblems({ normalMax: 2, borderlineMax: 4 }, true)).toEqual([])
    expect(
      rangeProblems({ normalMin: -5, normalMax: 5, borderlineMin: -10, borderlineMax: 10 }, false),
    ).toEqual([])
  })

  it('explains what is wrong', () => {
    expect(rangeProblems({}, false)).toEqual(['Set a normal minimum, a normal maximum or both.'])
    expect(rangeProblems({ normalMin: 9, normalMax: 3 }, false)).toEqual([
      'The normal minimum is above the normal maximum.',
    ])
    expect(rangeProblems({ normalMax: 2, borderlineMin: 1 }, false)).toEqual([
      'A borderline minimum needs a normal minimum.',
    ])
    expect(rangeProblems({ normalMin: 2, borderlineMax: 9 }, false)).toEqual([
      'A borderline maximum needs a normal maximum.',
    ])
    expect(
      rangeProblems({ normalMin: 3, normalMax: 9, borderlineMin: 4, borderlineMax: 8 }, false),
    ).toEqual([
      'The borderline minimum must be at or below the normal minimum.',
      'The borderline maximum must be at or above the normal maximum.',
    ])
    expect(rangeProblems({ normalMax: -1 }, true)).toEqual([
      'This measurement compares sizes (left and right alike), so limits can’t be negative.',
    ])
  })
})
