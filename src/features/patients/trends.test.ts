import { describe, expect, it } from 'vitest'
import type { Assessment } from '@/data'
import { trendSeries } from './trends'

const finalized = (id: string, date: string, results: Assessment['results']): Assessment => ({
  id,
  patientId: 'p',
  protocol: 'standing',
  status: 'finalized',
  assessedAt: date,
  createdAt: `${date}T09:00:00Z`,
  updatedAt: `${date}T09:00:00Z`,
  finalizedAt: `${date}T10:00:00Z`,
  results,
})

describe('trendSeries', () => {
  it('collects each result key across finalized assessments, oldest first', () => {
    const series = trendSeries([
      finalized('b', '2026-09-01', {
        cva_r: {
          value: 47,
          status: 'abnormal',
          range: { normalMin: 50, sex: 'any', origin: 'default' },
        },
        head_tilt: { value: -3.1, status: 'borderline', range: null },
      }),
      finalized('a', '2026-06-01', {
        cva_r: { value: 44, status: 'abnormal', range: null },
        cva_l: { value: null, status: 'unrated', range: null },
      }),
      {
        ...finalized('c', '2026-10-01', { cva_r: { value: 52, status: 'normal', range: null } }),
        status: 'draft',
      },
    ])
    expect(series.map((s) => s.key)).toEqual(['head_tilt', 'cva_r'])
    const cva = series.find((s) => s.key === 'cva_r')!
    expect(cva.points.map((p) => [p.date, p.value])).toEqual([
      ['2026-06-01', 44],
      ['2026-09-01', 47],
    ])
    expect(cva.range).toEqual({ normalMin: 50 })
    // Symmetric measurements plot their size.
    expect(series[0]?.points[0]).toMatchObject({ value: -3.1, plotted: 3.1, status: 'borderline' })
  })

  it('has nothing to show without finalized results', () => {
    expect(trendSeries([])).toEqual([])
  })
})
