import { describe, expect, it } from 'vitest'
import type { Assessment, ResultSnapshot } from '@/data'
import { compareRows, orderPair } from './compare-model'

const range = (normalMin?: number, normalMax?: number) => ({
  ...(normalMin !== undefined ? { normalMin } : {}),
  ...(normalMax !== undefined ? { normalMax } : {}),
  sex: 'any' as const,
  origin: 'default' as const,
})

const results: Record<string, ResultSnapshot> = {
  head_tilt: { value: -2.94, status: 'borderline', range: range(undefined, 2) },
  q_angle_r: { value: 8.5, status: 'abnormal', range: range(12, 18) },
  q_angle_l: { value: 10.5, status: 'abnormal', range: range(12, 18) },
  plumb_ant_pelvis: { value: null, status: 'unrated', range: null },
  cva_r: { value: 46.2, status: 'abnormal', range: range(50) },
}

const assessment = (patch: Partial<Assessment> = {}): Assessment => ({
  id: 'a2',
  patientId: 'p',
  protocol: 'standing',
  status: 'finalized',
  assessedAt: '2026-09-15',
  observations: '',
  notes: '',
  results,
  algorithmVersion: 'posture-2026.10',
  finalizedAt: '2026-09-15T10:00:00Z',
  createdAt: '2026-09-15T09:00:00Z',
  updatedAt: '2026-09-15T10:00:00Z',
  ...patch,
})

describe('compareRows', () => {
  const before = assessment({
    id: 'a1',
    assessedAt: '2026-06-01',
    results: {
      head_tilt: { value: 3.5, status: 'borderline', range: range(undefined, 2) },
      cva_r: { value: 44, status: 'abnormal', range: range(50) },
      q_angle_r: { value: 8.5, status: 'abnormal', range: range(12, 18) },
    },
  })
  const after = assessment()

  it('orders the pair, earlier first', () => {
    expect(orderPair(after, before).map((a) => a.id)).toEqual(['a1', 'a2'])
  })

  it('shows before, after, change and whether it improved', () => {
    const rows = compareRows(before, after)
    // Head tilt: 3.5° right lower → 2.9° left lower: the size went down by 0.6°, under 1°.
    expect(rows.find((r) => r.key === 'head_tilt')).toMatchObject({
      before: '3.5° – right side lower',
      after: '2.9° – left side lower',
      change: '−0.6°',
      result: 'unchanged',
    })
    expect(rows.find((r) => r.key === 'cva_r')).toMatchObject({
      name: 'Craniovertebral angle (CVA) (right)',
      change: '+2.2°',
      result: 'improved',
    })
    expect(rows.find((r) => r.key === 'q_angle_r')).toMatchObject({
      change: '0.0°',
      result: 'unchanged',
    })
    // Measured only once: no change.
    expect(rows.find((r) => r.key === 'q_angle_l')).toMatchObject({
      before: '—',
      change: '—',
      result: null,
    })
    expect(rows.some((r) => r.key === 'plumb_ant_pelvis')).toBe(false)
  })

  it('keeps earlier left-side measurements in protocol order after a right-only visit', () => {
    const right = {
      sit_cva_r: { value: 44, status: 'abnormal', range: range(50) },
      viewing_angle_r: { value: 15, status: 'unrated', range: null },
    } as const
    const rows = compareRows(
      assessment({
        ...before,
        protocol: 'sitting',
        results: { ...right, sit_cva_l: { value: 42.5, status: 'abnormal', range: range(50) } },
      }),
      assessment({ protocol: 'sitting', results: right }),
    )
    expect(rows.map((row) => row.key)).toEqual(['sit_cva_r', 'sit_cva_l', 'viewing_angle_r'])
    expect(rows[1]).toMatchObject({ before: '42.5°', after: '—', change: '—', result: null })
  })

  it('only compares one protocol', () => {
    expect(() => compareRows(before, assessment({ protocol: 'sitting' }))).toThrow('one protocol')
  })
})
