import { describe, expect, it } from 'vitest'
import { CLINIC_RANGE_EVIDENCE, DEFAULT_RANGES } from './defaults'
import { evaluateResults, rangeProblems, rate, resolveRange } from './evaluation'
import { MEASUREMENTS, getMeasurement, measurementById } from './registry'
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

  it('documents every measurement exactly once and never scores a clinic-only value', () => {
    expect(
      [...Object.keys(CLINIC_RANGE_EVIDENCE), ...DEFAULT_RANGES.map((r) => r.measurementId)].sort(),
    ).toEqual(MEASUREMENTS.map((m) => m.id).sort())
    for (const [id, evidence] of Object.entries(CLINIC_RANGE_EVIDENCE)) {
      expect(evidence?.url).toMatch(/^https:/)
      expect(statusOf(id, 5)).toBe('unrated')
      for (const sex of ['male', 'female', 'unspecified', 'other'] as const)
        expect(resolveRange(id, sex)).toBeNull()
    }
    for (const r of DEFAULT_RANGES) {
      expect(r.validated).toBe(true)
      expect(r.sourceUrl).toMatch(/^https:/)
      expect(r.sex).toBe('any')
    }
  })

  it.each([
    ['trunk_thigh', 90, 120],
    ['knee_angle', 90, 130],
    ['trunk_incline', 0, 30],
    ['elbow_angle', 90, 120],
    ['viewing_angle', 15, 20],
    ['viewing_distance', 50, 100],
  ] as const)('includes both limits for %s', (id, lo, hi) => {
    expect(statusOf(id, lo)).toBe('normal')
    expect(statusOf(id, hi)).toBe('normal')
    expect(statusOf(id, lo - 0.1)).toBe('abnormal')
    expect(statusOf(id, hi + 0.1)).toBe('abnormal')
  })
})

describe('resolveRange', () => {
  it('uses the general target unless overridden for that sex', () => {
    const overrides: ReferenceRange[] = [{ measurementId: 'cva', sex: 'male', normalMin: 45 }]
    expect(resolveRange('cva', 'male', overrides)?.range.normalMin).toBe(45)
    expect(resolveRange('cva', 'female', overrides)?.range.normalMin).toBe(50)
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
    expect(resolveRange('q_angle', 'female', overrides)?.range).toMatchObject({ normalMin: 11 })
    expect(resolveRange('q_angle', 'other', overrides)?.range).toMatchObject({
      normalMin: 11,
      note: 'Clinic',
    })
    expect(resolveRange('rearfoot', 'female', overrides)?.origin).toBe('clinic')
  })
})

describe('rate', () => {
  it.each(['cva', 'sit_cva'])(
    'screens %s below 50 on the displayed value without a borderline band',
    (id) => {
      expect(statusOf(id, 50)).toBe('normal')
      expect(statusOf(id, 49.96)).toBe('normal')
      expect(statusOf(id, 49.94)).toBe('abnormal')
      expect(statusOf(id, 48)).toBe('abnormal')
    },
  )

  it('applies clinic borderline bands to magnitudes and signed values', () => {
    const symmetric = { normalMax: 2, borderlineMax: 4 }
    expect(rate(-2.04, symmetric, true)).toBe('normal')
    expect(rate(-4, symmetric, true)).toBe('borderline')
    expect(rate(-4.1, symmetric, true)).toBe('abnormal')
    const signed = { normalMin: -5, normalMax: 5, borderlineMin: -10, borderlineMax: 10 }
    expect(rate(-7, signed, false)).toBe('borderline')
    expect(rate(7, signed, false)).toBe('borderline')
    expect(rate(10.5, signed, false)).toBe('abnormal')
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
      status: 'unrated',
      value: 16,
      range: null,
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
