// Golden tests, docs/SPEC.md §8.6: image 1000 × 2000 px, points in image coordinates, roll 0
// unless stated, each result within ±0.01. They run through the real measurement definitions
// and engine, so the landmark wiring is checked as well as the formulas.

import { describe, expect, it } from 'vitest'
import { levelDiff } from '../geometry/angles'
import { levelFrame, rollFromVerticalReference } from '../geometry/frame'
import { deriveAnteriorSign } from '../protocols/facing'
import { GOLDEN_SIZE, keypoints, viewInput } from '../test-helpers'
import type { Side, ViewCalibration, ViewId } from '../types'
import { computeMeasurement } from './engine'
import { directionOf } from './format'
import { measurementById } from './registry'

function measure(
  id: string,
  side: Side | null,
  view: ViewId,
  points: Record<string, readonly [number, number]>,
  calibration: Partial<ViewCalibration> = {},
): number {
  const result = computeMeasurement(measurementById(id), side, viewInput(view, points, calibration))
  expect(result.reason).toBeUndefined()
  return result.value ?? Number.NaN
}

function expectGolden(actual: number, expected: number) {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(0.01)
}

describe('§8.6 golden tests', () => {
  it('1. levelDiff with R=(400,700), L=(600,690) → +2.862 (right side lower)', () => {
    const frame = levelFrame(GOLDEN_SIZE)
    expectGolden(
      levelDiff(frame.toLevel({ x: 400, y: 700 }), frame.toLevel({ x: 600, y: 690 })),
      2.862,
    )

    const headTilt = measure('head_tilt', null, 'anterior', {
      EAR_R: [400, 700],
      EAR_L: [600, 690],
    })
    expectGolden(headTilt, 2.862)
    expect(directionOf(measurementById('head_tilt'), headTilt)).toBe('right side lower')
  })

  it('2. cva with anteriorSign 1, C7=(500,600): TRAGUS=(540,550) → 51.340; (560,555) → 36.870', () => {
    const cva = (tragus: readonly [number, number]) =>
      measure('cva', 'R', 'lateral_right', { C7: [500, 600], TRAGUS: tragus }, { anteriorSign: 1 })
    expectGolden(cva([540, 550]), 51.34)
    expectGolden(cva([560, 555]), 36.87)
  })

  it('3. nose=(440,560), ear=(460,550) gives anteriorSign -1; then cva → 51.340', () => {
    const sign = deriveAnteriorSign(keypoints({ 0: [440, 560], 8: [460, 550] }), 'R', 1)
    expect(sign).toBe(-1)
    const cva = measure(
      'cva',
      'R',
      'lateral_right',
      { C7: [500, 600], TRAGUS: [460, 550] },
      { anteriorSign: sign },
    )
    expectGolden(cva, 51.34)
  })

  it('4. rearfoot_r → +9.462 (eversion) / -9.462 (inversion); calcaneal_vertical_r → +9.462', () => {
    const feet = (heelX: number) =>
      ({
        CALF_R: [700, 1700],
        ACH_MID_R: [700, 1850],
        ACH_INS_R: [700, 1880],
        HEEL_R: [heelX, 1940],
      }) as const
    const rearfoot = measure('rearfoot', 'R', 'posterior_feet', feet(710))
    expectGolden(rearfoot, 9.462)
    expect(directionOf(measurementById('rearfoot'), rearfoot)).toBe('eversion')

    const inverted = measure('rearfoot', 'R', 'posterior_feet', feet(690))
    expectGolden(inverted, -9.462)
    expect(directionOf(measurementById('rearfoot'), inverted)).toBe('inversion')

    expectGolden(measure('calcaneal_vertical', 'R', 'posterior_feet', feet(710)), 9.462)
  })

  it('5. rearfoot_l with HEEL=(290,1940) → +9.462 (eversion)', () => {
    const rearfoot = measure('rearfoot', 'L', 'posterior_feet', {
      CALF_L: [300, 1700],
      ACH_MID_L: [300, 1850],
      ACH_INS_L: [300, 1880],
      HEEL_L: [290, 1940],
    })
    expectGolden(rearfoot, 9.462)
    expect(directionOf(measurementById('rearfoot'), rearfoot)).toBe('eversion')
  })

  it('6. knee_sagittal: +5.725 (hyperextension), -5.725 (flexion), and the flip with anteriorSign -1', () => {
    const knee = (lfeX: number, anteriorSign: 1 | -1) =>
      measure(
        'knee_sagittal',
        'R',
        'lateral_right',
        { GT: [500, 1000], LFE: [lfeX, 1400], LM: [500, 1800] },
        { anteriorSign },
      )
    const def = measurementById('knee_sagittal')
    expectGolden(knee(480, 1), 5.725)
    expect(directionOf(def, knee(480, 1))).toBe('hyperextension')
    expectGolden(knee(520, 1), -5.725)
    expect(directionOf(def, knee(520, 1))).toBe('flexion')
    expectGolden(knee(520, -1), 5.725)
  })

  it('7. q_angle with ASIS=(400,1000), PAT=(460,1400), TT=(460,1460) → 8.531', () => {
    const q = measure('q_angle', 'R', 'anterior', {
      ASIS_R: [400, 1000],
      PAT_R: [460, 1400],
      TT_R: [460, 1460],
    })
    expectGolden(q, 8.531)
  })

  it('8. vertical reference (500,1800)→(535,800) gives roll 2.0045; levelDiff -2.0045 → 0 corrected', () => {
    const roll = rollFromVerticalReference({ x: 500, y: 1800 }, { x: 535, y: 800 })
    expectGolden(roll, 2.0045)

    const ears = { EAR_R: [400, 700], EAR_L: [600, 707] } as const
    expectGolden(measure('head_tilt', null, 'anterior', ears), -2.0045)
    expectGolden(measure('head_tilt', null, 'anterior', ears, { rollCorrectionDeg: roll }), 0)

    const corrected = levelFrame(GOLDEN_SIZE, roll)
    expectGolden(
      levelDiff(corrected.toLevel({ x: 400, y: 700 }), corrected.toLevel({ x: 600, y: 707 })),
      0,
    )
  })

  it('9. trunk_thigh 90.000 and 101.768; viewing_angle 17.745; elbow_angle 90.000', () => {
    const trunkThigh = (acr: readonly [number, number]) =>
      measure('trunk_thigh', 'R', 'sit_right', { ACR: acr, GT: [300, 1000], LFE: [700, 1000] })
    expectGolden(trunkThigh([300, 500]), 90)
    expectGolden(trunkThigh([200, 520]), 101.768)

    expectGolden(
      measure('viewing_angle', 'R', 'sit_right', { EYE: [400, 400], SCR_MID: [900, 560] }),
      17.745,
    )
    expectGolden(
      measure('elbow_angle', 'R', 'sit_right', {
        ACR: [350, 550],
        ELB: [350, 850],
        WRS: [650, 850],
      }),
      90,
    )
  })

  it('10. shoulder_angle with anteriorSign 1, C7=(500,600), HH=(530,640) → 53.130', () => {
    const angle = measure(
      'shoulder_angle',
      'R',
      'lateral_right',
      { C7: [500, 600], HH: [530, 640] },
      { anteriorSign: 1 },
    )
    expectGolden(angle, 53.13)
  })
})
