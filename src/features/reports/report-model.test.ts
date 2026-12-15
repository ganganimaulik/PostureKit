import { describe, expect, it } from 'vitest'
import type { Assessment, AssessmentView, Patient, ResultSnapshot } from '@/data'
import { buildReport, clinicFor, notAssessed, patientFor, signed } from './report-model'

const range = (normalMin?: number, normalMax?: number) => ({
  ...(normalMin !== undefined ? { normalMin } : {}),
  ...(normalMax !== undefined ? { normalMax } : {}),
  sex: 'any' as const,
  origin: 'default' as const,
})

const results: Record<string, ResultSnapshot> = {
  head_tilt: { value: -2.94, status: 'borderline', range: range(undefined, 2) },
  shoulder_level_ant: {
    value: 1.2,
    status: 'normal',
    range: range(undefined, 2),
    secondary: { value: 0.8, unit: 'cm' },
  },
  q_angle_r: { value: 8.5, status: 'abnormal', range: range(12, 18) },
  q_angle_l: { value: 10.5, status: 'abnormal', range: range(12, 18) },
  plumb_ant_head: { value: 1.5, status: 'unrated', range: null },
  plumb_ant_pelvis: { value: null, status: 'unrated', range: null },
  cva_r: { value: 46.2, status: 'abnormal', range: range(50) },
}

const assessment = (patch: Partial<Assessment> = {}): Assessment => ({
  id: 'a2',
  patientId: 'p',
  protocol: 'standing',
  status: 'finalized',
  assessedAt: '2026-09-15',
  clinicianName: 'Dr Mehta',
  complaint: 'Neck pain',
  observations: 'Head (front view): left side lower by 2.9°.\n\n',
  notes: 'Review in 6 weeks.',
  results,
  algorithmVersion: 'posture-2026.10',
  finalizedAt: '2026-09-15T10:00:00Z',
  createdAt: '2026-09-15T09:00:00Z',
  updatedAt: '2026-09-15T10:00:00Z',
  ...patch,
})

const view = (id: AssessmentView['view'], patch: Partial<AssessmentView> = {}): AssessmentView => ({
  id,
  assessmentId: 'a2',
  view: id,
  imageId: `img-${id}`,
  width: 1000,
  height: 2000,
  landmarks: [],
  calibration: { rollCorrectionDeg: 0 },
  completed: true,
  ...patch,
})

const patient: Patient = {
  id: 'p',
  patientCode: 'P-0007',
  fullName: 'Asha Rao',
  dob: '1990-10-02',
  sex: 'female',
  heightCm: 162,
  createdAt: '',
  updatedAt: '',
}

describe('buildReport', () => {
  const views = [
    view('anterior'),
    view('posterior', { excludedReason: "Can't stand unaided", imageId: undefined }),
    view('lateral_right'),
  ]
  const model = buildReport({
    assessment: assessment(),
    patient,
    clinic: { clinicName: ' Spine Care ', phone: '+91 98765 43210', website: 'spine.example' },
    views,
    images: { anterior: 'data:image/jpeg;base64,AAAA' },
  })

  it('has the clinic, patient and summary', () => {
    expect(model.title).toBe('Standing posture assessment')
    expect(model.clinic).toEqual({
      name: 'Spine Care',
      contact: ['+91 98765 43210', 'spine.example'],
    })
    expect(model.patient).toEqual({
      name: 'Asha Rao',
      code: 'P-0007',
      age: '35 years',
      sex: 'Female',
      height: '162 cm',
      date: '15 Sep 2026',
      clinician: 'Dr Mehta',
      complaint: 'Neck pain',
    })
    expect(model.summary).toEqual(['Head (front view): left side lower by 2.9°.'])
    expect(model.notes).toBe('Review in 6 weeks.')
    expect(model.algorithmVersion).toBe('posture-2026.10')
  })

  it('has a table per measured view, with value and direction apart', () => {
    expect(model.views.map((v) => [v.id, !!v.image])).toEqual([
      ['anterior', true],
      ['lateral_right', false],
    ])
    const front = model.views[0]!.rows
    expect(front.find((r) => r.key === 'head_tilt')).toEqual({
      key: 'head_tilt',
      name: 'Head tilt',
      value: '2.9°',
      direction: 'left side lower',
      reference: '≤ 2°',
      status: 'borderline',
    })
    expect(front.find((r) => r.key === 'shoulder_level_ant')?.value).toBe('1.2° (0.8 cm)')
    expect(front.find((r) => r.key === 'q_angle_r')?.name).toBe('Q angle (right)')
    // Side views hold one side, so no side word; plumb lines have their own section.
    expect(model.views[1]!.rows.find((r) => r.key === 'cva_r')?.name).toBe(
      'Craniovertebral angle (CVA)',
    )
    expect(front.some((r) => r.key.startsWith('plumb_'))).toBe(false)
    expect(model.plumb.map((r) => [r.key, r.view, r.value])).toEqual([
      ['plumb_ant_head', 'Front', '1.5 cm'],
    ])
    expect(model.notAssessed).toEqual([
      "Back: excluded (Can't stand unaided)",
      'Left side: no photo',
    ])
  })

  it('compares right with left and explains each measurement', () => {
    expect(model.rightLeft).toContainEqual({
      name: 'Q angle',
      right: '8.5°',
      left: '10.5°',
      difference: '−2.0°',
    })
    expect(model.appendix.map((a) => a.name)).toContain('Q angle')
    expect(model.appendix.find((a) => a.name === 'Head tilt')?.definition).toMatch(/ear lobules/)
  })

  it('needs a finalized assessment', () => {
    expect(() =>
      buildReport({
        assessment: assessment({ status: 'draft' }),
        patient,
        clinic: null,
        views,
        images: {},
      }),
    ).toThrow('finalized')
  })
})

describe('report parts', () => {
  it('names the clinic even before setup', () => {
    expect(clinicFor(null)).toEqual({ contact: [] })
    expect(clinicFor({ reportFooter: ' Thank you ' }, 'data:image/png;base64,AA')).toMatchObject({
      footer: 'Thank you',
      logo: 'data:image/png;base64,AA',
    })
  })

  it('copes with a deleted patient', () => {
    expect(patientFor(null, assessment())).toMatchObject({ name: 'Unknown patient', code: '—' })
  })

  it('leaves the optional heel close-up out of "not assessed"', () => {
    expect(notAssessed('standing', [])).toEqual([
      'Front: no photo',
      'Back: no photo',
      'Right side: no photo',
      'Left side: no photo',
    ])
  })

  it('signs differences', () => {
    expect(signed(2, 'deg')).toBe('+2.0°')
    expect(signed(-0.5, 'cm')).toBe('−0.5 cm')
    expect(signed(0, 'deg')).toBe('0.0°')
  })
})

it('omits unrelated views from a focused report and its missing photo list', () => {
  const model = buildReport({
    assessment: assessment({
      protocol: 'combined',
      focus: { name: 'Tilt', keys: ['head_tilt'] },
      results: { head_tilt: results.head_tilt! },
    }),
    patient,
    clinic: {},
    views: [view('anterior')],
    images: {},
  })
  expect(model.title).toBe('Tilt posture assessment')
  expect(model.notAssessed).toEqual([])
  expect(model.views.map((v) => v.id)).toEqual(['anterior'])
  expect(model.views[0]?.rows.map((r) => r.key)).toEqual(['head_tilt'])
})
