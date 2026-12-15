import { describe, expect, it } from 'vitest'
import { getLandmarkDefinition, getView, PROTOCOLS, VIEWS } from '../protocols/views'
import { viewInput } from '../test-helpers'
import { PROTOCOL_IDS } from '../types'
import { sided, toCm } from './definitions/shared'
import { computeMeasurement, computeResults } from './engine'
import {
  getMeasurement,
  MEASUREMENTS,
  measurementById,
  measurementOrder,
  measurementsFor,
  REGIONS,
  resultKey,
  resultKeys,
  viewMeasurements,
} from './registry'

describe('registry', () => {
  it('has unique ids and the expected result keys per protocol', () => {
    const ids = MEASUREMENTS.map((m) => m.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(measurementsFor('standing').flatMap(resultKeys)).toHaveLength(35)
    expect(measurementsFor('sitting').flatMap(resultKeys)).toHaveLength(20)
    expect(resultKeys(measurementById('q_angle'))).toEqual(['q_angle_r', 'q_angle_l'])
    expect(resultKeys(measurementById('head_tilt'))).toEqual(['head_tilt'])
    expect(resultKey('cva', 'L')).toBe('cva_l')
  })

  it('every measurement reads landmarks that exist in its view, for each side', () => {
    for (const def of MEASUREMENTS) {
      for (const side of def.sides ?? [null]) {
        const source = def.source(side)
        expect(getView(source.view).protocol, def.id).toBe(def.protocol)
        for (const id of Object.values(source.landmarks)) {
          expect(getLandmarkDefinition(source.view, id), `${def.id} ${side} → ${id}`).toBeDefined()
        }
      }
    }
  })

  it('bilateral side-view measurements read R from the right view and L from the left', () => {
    expect(measurementById('cva').source('R').view).toBe('lateral_right')
    expect(measurementById('cva').source('L').view).toBe('lateral_left')
    expect(measurementById('elbow_angle').source('L').view).toBe('sit_left')
    expect(measurementById('q_angle').source('L').landmarks).toEqual({
      asis: 'ASIS_L',
      pat: 'PAT_L',
      tt: 'TT_L',
    })
  })

  it('lists the measurements each view produces', () => {
    const keys = (view: Parameters<typeof viewMeasurements>[0]) =>
      viewMeasurements(view).map(({ def, side }) => resultKey(def.id, side))
    expect(keys('lateral_left')).toEqual([
      'cva_l',
      'plumb_sag_tragus_l',
      'shoulder_angle_l',
      'plumb_sag_hh_l',
      'pelvic_tilt_l',
      'plumb_sag_gt_l',
      'knee_sagittal_l',
      'plumb_sag_lfe_l',
    ])
    expect(keys('posterior_feet')).toEqual([
      'calcaneal_vertical_r',
      'calcaneal_vertical_l',
      'rearfoot_r',
      'rearfoot_l',
    ])
    // Every result key belongs to exactly one view.
    const all = Object.keys(VIEWS).flatMap((view) => keys(view as keyof typeof VIEWS))
    expect(all.sort()).toEqual(MEASUREMENTS.flatMap(resultKeys).sort())
  })

  it('is ordered head to foot within each protocol', () => {
    const regionIndex = (id: string) => REGIONS.findIndex((r) => r.id === id)
    for (const protocol of PROTOCOL_IDS) {
      const order = measurementsFor(protocol).map((m) => regionIndex(m.region))
      expect(order.every((index) => index >= 0)).toBe(true)
      expect([...order].sort((a, b) => a - b)).toEqual(order)
    }
    expect(measurementOrder('head_tilt')).toBeLessThan(measurementOrder('rearfoot'))
    expect(measurementOrder('nope')).toBe(Number.MAX_SAFE_INTEGER)
  })

  it('has a label, definition and a symmetric flag matching the lowerAbs rule', () => {
    for (const def of MEASUREMENTS) {
      expect(def.label.length, def.id).toBeGreaterThan(0)
      expect(def.definition.length, def.id).toBeGreaterThan(0)
      expect(def.symmetric, def.id).toBe(def.better === 'lowerAbs')
      expect(def.needsCalibration, def.id).toBe(def.unit === 'cm')
    }
  })

  it('shared helpers default a missing side to right and need a scale for cm', () => {
    expect(sided('ASIS', null)).toBe('ASIS_R')
    expect(toCm(50, { side: null, anteriorSign: 1, plumbOffsetPx: 0 })).toBeNaN()
    expect(toCm(50, { side: null, anteriorSign: 1, plumbOffsetPx: 0, pxPerCm: 10 })).toBe(5)
  })

  it('looks measurements up by id', () => {
    expect(getMeasurement('cva')?.label).toBe('Craniovertebral angle (CVA)')
    expect(getMeasurement('nope')).toBeUndefined()
    expect(() => measurementById('nope')).toThrow('Unknown measurement: nope')
  })
})

describe('computeMeasurement', () => {
  const headTilt = measurementById('head_tilt')

  it('reports why a value is missing', () => {
    expect(computeMeasurement(headTilt, null, undefined)).toMatchObject({
      key: 'head_tilt',
      view: 'anterior',
      value: null,
      reason: 'missing-view',
    })
    const excluded = { ...viewInput('anterior', { EAR_R: [1, 1], EAR_L: [2, 2] }), excluded: true }
    expect(computeMeasurement(headTilt, null, excluded)).toMatchObject({
      value: null,
      reason: 'excluded',
    })
    expect(
      computeMeasurement(
        measurementById('q_angle'),
        'L',
        viewInput('anterior', { ASIS_L: [1, 1] }),
      ),
    ).toMatchObject({
      key: 'q_angle_l',
      value: null,
      reason: 'missing-landmarks',
      missing: ['PAT_L', 'TT_L'],
    })
    expect(
      computeMeasurement(headTilt, null, viewInput('anterior', { EAR_R: [5, 5], EAR_L: [5, 5] })),
    ).toMatchObject({ value: null, reason: 'degenerate' })
  })

  it('cm measurements need calibration', () => {
    const def = measurementById('viewing_distance')
    const points = { EYE: [100, 100], SCR_MID: [400, 500] } as const
    for (const pxPerCm of [undefined, 0, -3]) {
      expect(
        computeMeasurement(def, 'R', viewInput('sit_right', points, { pxPerCm })),
      ).toMatchObject({
        value: null,
        reason: 'needs-calibration',
      })
    }
    expect(
      computeMeasurement(def, 'R', viewInput('sit_right', points, { pxPerCm: 5 })).value,
    ).toBeCloseTo(100, 9)
  })

  it('shoulder level adds the height difference in cm only when calibrated', () => {
    const def = measurementById('shoulder_level_ant')
    const points = { ACR_R: [300, 420], ACR_L: [700, 400] } as const
    expect(computeMeasurement(def, null, viewInput('anterior', points)).secondary).toBeUndefined()
    const calibrated = computeMeasurement(def, null, viewInput('anterior', points, { pxPerCm: 10 }))
    expect(calibrated.value).toBeGreaterThan(0)
    expect(calibrated.secondary).toEqual({ value: 2, unit: 'cm' })
  })

  it('front and back plumb lines use the mid-ankles/heels plus the drag offset', () => {
    const front = viewInput(
      'anterior',
      { EAR_R: [480, 200], EAR_L: [540, 200], ANK_R: [450, 1900], ANK_L: [530, 1900] },
      { pxPerCm: 10 },
    )
    // Ear midpoint 510, ankle midpoint 490: 20 px image-right = 2 cm to the patient's left.
    const head = computeMeasurement(measurementById('plumb_ant_head'), null, front)
    expect(head.value).toBeCloseTo(2, 9)
    const shifted = { ...front, calibration: { ...front.calibration, plumbOffsetPx: 20 } }
    expect(computeMeasurement(measurementById('plumb_ant_head'), null, shifted).value).toBeCloseTo(
      0,
      9,
    )

    const back = viewInput(
      'posterior',
      { C7: [470, 300], HEEL_R: [540, 1950], HEEL_L: [460, 1950] },
      { pxPerCm: 10 },
    )
    expect(computeMeasurement(measurementById('plumb_post_c7'), null, back).value).toBeCloseTo(
      -3,
      9,
    )
  })

  it('sagittal plumb deviation is positive anterior, following the facing direction', () => {
    const def = measurementById('plumb_sag_tragus')
    const points = { TRAGUS: [560, 200], LM: [500, 1900] } as const
    const facingRight = viewInput('lateral_right', points, { pxPerCm: 10, anteriorSign: 1 })
    expect(computeMeasurement(def, 'R', facingRight).value).toBeCloseTo(6, 9)
    const facingLeft = viewInput('lateral_right', points, { pxPerCm: 10, anteriorSign: -1 })
    expect(computeMeasurement(def, 'R', facingLeft).value).toBeCloseTo(-6, 9)
  })

  it('side views fall back to the view default facing', () => {
    const def = measurementById('cva')
    // Tragus image-left of C7: forward for a patient facing left (the left view's default).
    const points = { C7: [500, 600], TRAGUS: [460, 550] } as const
    expect(computeMeasurement(def, 'L', viewInput('lateral_left', points)).value).toBeCloseTo(
      51.34,
      2,
    )
    expect(computeMeasurement(def, 'R', viewInput('lateral_right', points)).value).toBeCloseTo(
      180 - 51.34,
      2,
    )
  })

  it('knee sagittal is degenerate when GT and LM are level', () => {
    const def = measurementById('knee_sagittal')
    const flat = viewInput('lateral_right', { GT: [100, 1000], LFE: [300, 990], LM: [500, 1000] })
    expect(computeMeasurement(def, 'R', flat).reason).toBe('degenerate')
  })

  it('the sitting and pelvic-tilt formulas follow their stated signs', () => {
    const sit = (id: string, points: Record<string, readonly [number, number]>) =>
      computeMeasurement(
        measurementById(id),
        'R',
        viewInput('sit_right', points, { anteriorSign: 1 }),
      ).value
    // Shoulder behind the hip (facing right): reclined is positive.
    expect(sit('trunk_incline', { GT: [500, 1000], ACR: [400, 500] })).toBeGreaterThan(0)
    expect(sit('trunk_incline', { GT: [500, 1000], ACR: [600, 500] })).toBeLessThan(0)
    // Knee lower than the hip is positive.
    expect(sit('thigh_angle', { GT: [300, 1000], LFE: [700, 1100] })).toBeGreaterThan(0)
    // Wrist above the elbow is positive.
    expect(sit('forearm_angle', { ELB: [300, 900], WRS: [600, 850] })).toBeGreaterThan(0)
    // Screen top at eye level is 0.
    expect(sit('screen_top_angle', { EYE: [300, 400], SCR_TOP: [800, 400] })).toBe(0)
    expect(sit('knee_angle', { GT: [300, 1000], LFE: [700, 1000], LM: [700, 1400] })).toBeCloseTo(
      90,
      9,
    )
    expect(sit('sit_cva', { C7: [500, 600], TRAGUS: [540, 550] })).toBeCloseTo(51.34, 2)

    // PSIS higher than ASIS is anterior tilt (positive).
    const tilt = computeMeasurement(
      measurementById('pelvic_tilt'),
      'R',
      viewInput('lateral_right', { ASIS_S: [600, 1000], PSIS_S: [450, 960] }),
    )
    expect(tilt.value).toBeGreaterThan(0)
  })
})

describe('computeResults', () => {
  it('returns every result key of the protocol in registry order', () => {
    for (const protocol of PROTOCOL_IDS) {
      const results = computeResults(protocol, [])
      expect(results.map((r) => r.key)).toEqual(measurementsFor(protocol).flatMap(resultKeys))
      expect(results.every((r) => r.reason === 'missing-view')).toBe(true)
    }
  })

  it('routes each result to its view', () => {
    const results = computeResults('standing', [
      viewInput('anterior', { EAR_R: [400, 700], EAR_L: [600, 690] }),
    ])
    expect(results.find((r) => r.key === 'head_tilt')?.value).toBeCloseTo(2.862, 3)
    expect(results.find((r) => r.key === 'cva_r')?.reason).toBe('missing-view')
    expect(results.find((r) => r.key === 'q_angle_r')?.reason).toBe('missing-landmarks')
    expect(new Set(results.map((r) => r.view))).toEqual(new Set(PROTOCOLS.standing.views))
  })
})

it('measures squat angles and reports inward shin tilt consistently on both legs', () => {
  const results = computeResults('squat', [
    viewInput('squat_front', {
      PAT_R: [400, 900],
      ANK_R: [300, 1000],
      PAT_L: [600, 900],
      ANK_L: [700, 1000],
    }),
    viewInput('squat_right', { HH: [500, 600], GT: [300, 800], LFE: [700, 800], LM: [700, 1200] }),
  ])
  const values = Object.fromEntries(results.map((r) => [r.key, r.value]))
  expect(values).toMatchObject({
    squat_shin_front_r: 45,
    squat_shin_front_l: 45,
    squat_trunk_r: 45,
    squat_hip_r: 45,
    squat_knee_r: 90,
    squat_shin_side_r: 0,
    squat_knee_l: null,
  })
})
