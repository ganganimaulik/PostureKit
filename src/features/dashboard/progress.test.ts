import { describe, expect, it } from 'vitest'
import type { AssessmentView } from '@/data'
import { draftProgress } from './progress'

const view = (id: AssessmentView['view'], patch: Partial<AssessmentView> = {}): AssessmentView => ({
  id,
  assessmentId: 'a',
  view: id,
  imageId: 'img',
  width: 600,
  height: 900,
  landmarks: [],
  calibration: { rollCorrectionDeg: 0 },
  completed: false,
  ...patch,
})

describe('draftProgress', () => {
  it('starts on capture with nothing ready', () => {
    expect(draftProgress('standing', [])).toEqual({ ready: 0, total: 0, next: 'capture' })
  })

  it('ignores excluded views and goes to analyse when only landmarks remain', () => {
    const views = [
      view('anterior'),
      view('posterior', { excludedReason: 'Cannot stand' }),
      view('lateral_right', { excludedReason: 'x' }),
      view('lateral_left', { excludedReason: 'x' }),
    ]
    expect(draftProgress('standing', views)).toEqual({ ready: 0, total: 1, next: 'analyse' })
  })

  it('counts an optional view once it has a photo, and is ready for review at the end', () => {
    const confirmed = (ids: string[]) =>
      ids.map((id) => ({ id, x: 1, y: 1, source: 'manual' as const, confirmed: true }))
    const sitting = [
      view('sit_right', {
        landmarks: confirmed(['EYE', 'TRAGUS', 'C7', 'ACR', 'ELB', 'WRS', 'GT', 'LFE', 'LM']),
      }),
      view('sit_left', {
        landmarks: confirmed(['EYE', 'TRAGUS', 'C7', 'ACR', 'ELB', 'WRS', 'GT', 'LFE', 'LM']),
      }),
    ]
    expect(draftProgress('sitting', sitting)).toEqual({ ready: 2, total: 2, next: 'review' })
    expect(draftProgress('standing', [view('posterior_feet')]).total).toBe(1)
  })
})
