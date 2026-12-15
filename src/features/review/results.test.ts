import { describe, expect, it } from 'vitest'
import type { AssessmentView } from '@/data'
import { byRegion, evaluate, liveRows, snapshotRows, toSnapshot, viewInputs } from './results'

const view = (patch: Partial<AssessmentView>): AssessmentView => ({
  id: 'v',
  assessmentId: 'a',
  view: 'anterior',
  imageId: 'img',
  width: 1000,
  height: 2000,
  landmarks: [],
  calibration: { rollCorrectionDeg: 0 },
  completed: false,
  ...patch,
})

const ears = [
  { id: 'EAR_R', x: 400, y: 700, source: 'manual' as const, confirmed: true },
  { id: 'EAR_L', x: 600, y: 690, source: 'manual' as const, confirmed: true },
]

describe('review results', () => {
  it('measures views with a photo, flags excluded ones and skips the rest', () => {
    const inputs = viewInputs([
      view({ landmarks: ears }),
      view({
        view: 'posterior',
        excludedReason: 'Cannot stand',
        imageId: undefined,
        width: undefined,
      }),
      view({ view: 'lateral_right', imageId: undefined }),
    ])
    expect(inputs.map((i) => [i.view, i.excluded ?? false])).toEqual([
      ['anterior', false],
      ['posterior', true],
    ])
  })

  it('rates a draft live and stores the same in the snapshot', () => {
    const results = evaluate('standing', [view({ landmarks: ears })], {
      sex: 'female',
      overrides: [{ measurementId: 'head_tilt', sex: 'any', normalMax: 2, borderlineMax: 4 }],
    })
    const head = liveRows(results).find((r) => r.key === 'head_tilt')
    expect(head).toMatchObject({
      status: 'borderline',
      range: { normalMax: 2 },
      placeholder: false,
    })
    expect(head?.value).toBeCloseTo(2.862, 3)

    const snapshot = toSnapshot(results)
    expect(snapshot.head_tilt).toEqual({
      value: head?.value,
      status: 'borderline',
      range: { normalMax: 2, borderlineMax: 4, sex: 'any', origin: 'clinic' },
    })
    expect(snapshot.cva_r).toEqual({ value: null, status: 'unrated', range: expect.any(Object) })

    const stored = snapshotRows('standing', snapshot)
    expect(stored.find((r) => r.key === 'head_tilt')).toMatchObject({
      value: head?.value,
      status: 'borderline',
      range: { normalMax: 2, borderlineMax: 4 },
    })
    expect(stored.map((r) => r.key)).toEqual(results.map((r) => r.key))
  })

  it('preserves historical default ratings while a new draft uses the current ranges', () => {
    const historical = snapshotRows('standing', {
      head_tilt: {
        value: 2.9,
        status: 'borderline',
        range: { normalMax: 2, borderlineMax: 4, sex: 'any', origin: 'default' },
      },
    })
    expect(historical[0]).toMatchObject({
      status: 'borderline',
      range: { normalMax: 2, borderlineMax: 4 },
    })
    const current = evaluate('standing', [view({ landmarks: ears })], {
      sex: 'female',
      overrides: [],
    })
    expect(toSnapshot(current).head_tilt).toMatchObject({ status: 'unrated', range: null })
  })

  it('keeps a secondary value in the snapshot', () => {
    const shoulders = [
      { id: 'ACR_R', x: 400, y: 700, source: 'manual' as const, confirmed: true },
      { id: 'ACR_L', x: 600, y: 690, source: 'manual' as const, confirmed: true },
    ]
    const results = evaluate(
      'standing',
      [view({ landmarks: shoulders, calibration: { rollCorrectionDeg: 0, pxPerCm: 10 } })],
      { sex: 'male', overrides: [] },
    )
    expect(toSnapshot(results).shoulder_level_ant?.secondary).toEqual({ value: 1, unit: 'cm' })
    const row = snapshotRows('standing', toSnapshot(results)).find(
      (r) => r.key === 'shoulder_level_ant',
    )
    expect(row?.secondary).toEqual({ value: 1, unit: 'cm' })
  })

  it('groups rows head to foot by region', () => {
    const results = evaluate('sitting', [], { sex: 'unspecified', overrides: [] })
    expect(byRegion(liveRows(results)).map((group) => group.region.id)).toEqual([
      'head',
      'screen',
      'arms',
      'trunk',
      'pelvis',
      'knees',
    ])
  })
})
