import { describe, expect, it } from 'vitest'
import { rollFromVerticalReference } from '../geometry/frame'
import { PROTOCOLS, templatePosition, VIEWS } from '../protocols'
import { landmark, viewInput } from '../test-helpers'
import { PROTOCOL_IDS, type Landmark, type Point, type Side, type ViewId } from '../types'
import { computeMeasurement, computeResults, type ViewInput } from './engine'
import { formatMagnitude } from './format'
import { measurementShapes, type MeasurementShapes } from './overlay'
import { measurementById } from './registry'

function shapes(id: string, side: Side | null, input: ViewInput): MeasurementShapes {
  const result = computeMeasurement(measurementById(id), side, input)
  const drawn = measurementShapes(result, input)
  if (!drawn) throw new Error(`${id} has no shapes`)
  return drawn
}

function expectPoint(actual: Point, x: number, y: number) {
  expect(actual.x).toBeCloseTo(x, 6)
  expect(actual.y).toBeCloseTo(y, 6)
}

describe('measurementShapes', () => {
  it('levels: the segment R → L against the horizontal through R', () => {
    const input = viewInput('anterior', { EAR_R: [400, 700], EAR_L: [600, 690] })
    const drawn = shapes('head_tilt', null, input)
    const [measure, reference] = drawn.segments
    expect(measure?.kind).toBe('measure')
    expectPoint(measure!.from, 400, 700)
    expectPoint(measure!.to, 600, 690)
    expect(reference?.kind).toBe('reference')
    expectPoint(reference!.to, 400 + Math.hypot(200, 10), 700)
    // L is up and to the right: the arc runs anticlockwise on screen from the horizontal.
    expect(drawn.arc?.startDeg).toBeCloseTo(-2.862, 3)
    expect(drawn.arc?.sweepDeg).toBeCloseTo(2.862, 3)
    expect(drawn.label.text).toBe('2.9°')
    expect(drawn.landmarkIds).toEqual(['EAR_R', 'EAR_L'])
  })

  it('draws the references in the level frame (golden test 8)', () => {
    const input = viewInput(
      'anterior',
      { EAR_R: [400, 700], EAR_L: [600, 707] },
      { rollCorrectionDeg: rollFromVerticalReference({ x: 500, y: 1800 }, { x: 535, y: 800 }) },
    )
    const drawn = shapes('head_tilt', null, input)
    // Corrected for roll the ears are level, so the reference lies along the segment.
    expectPoint(drawn.segments[1]!.to, 600, 707)
    expect(drawn.arc?.sweepDeg).toBeCloseTo(0, 2)
    expect(drawn.label.text).toBe('0.0°')
  })

  it('fromVertical: the trunk against the vertical, up or down', () => {
    const spine = shapes(
      'spinal_alignment',
      null,
      viewInput('posterior', { C7: [520, 600], PSIS_R: [480, 1000], PSIS_L: [520, 1000] }),
    )
    expectPoint(spine.segments[0]!.from, 500, 1000)
    expectPoint(spine.segments[1]!.to, 500, 1000 - Math.hypot(20, 400))
    expect(spine.arc?.sweepDeg).toBeCloseTo(2.862, 3)

    const heel = shapes(
      'calcaneal_vertical',
      'R',
      viewInput('posterior_feet', { ACH_INS_R: [700, 1880], HEEL_R: [710, 1940] }),
    )
    // The heel points down, so the reference vertical does too.
    expectPoint(heel.segments[1]!.to, 700, 1880 + Math.hypot(10, 60))
    expect(heel.arc?.sweepDeg).toBeCloseTo(9.462, 3)
  })

  it('joint: two arms from the vertex (golden test 9)', () => {
    const drawn = shapes(
      'elbow_angle',
      'R',
      viewInput('sit_right', { ACR: [350, 550], ELB: [350, 850], WRS: [650, 850] }),
    )
    expectPoint(drawn.arc!.center, 350, 850)
    expect(drawn.arc?.startDeg).toBeCloseTo(-90, 6)
    expect(drawn.arc?.sweepDeg).toBeCloseTo(90, 6)
    expect(drawn.label.text).toBe('90.0°')
    // The label is pushed out between the arms.
    expect(drawn.label.direction.x).toBeCloseTo(Math.SQRT1_2, 6)
    expect(drawn.label.direction.y).toBeCloseTo(-Math.SQRT1_2, 6)
  })

  it('bend: the turn away from straight at the vertex (golden test 7)', () => {
    const drawn = shapes(
      'q_angle',
      'R',
      viewInput('anterior', { ASIS_R: [400, 1000], PAT_R: [460, 1400], TT_R: [460, 1460] }),
    )
    const straight = drawn.segments.find((s) => s.kind === 'reference')!
    expectPoint(straight.from, 460, 1400)
    expect(Math.hypot(straight.to.x - 460, straight.to.y - 1400)).toBeCloseTo(60, 6)
    expect(drawn.arc?.sweepDeg).toBeCloseTo(8.531, 3)
  })

  it('lines: the leg direction redrawn through the heel line (golden test 4)', () => {
    const drawn = shapes(
      'rearfoot',
      'R',
      viewInput('posterior_feet', {
        CALF_R: [700, 1700],
        ACH_MID_R: [700, 1850],
        ACH_INS_R: [700, 1880],
        HEEL_R: [710, 1940],
      }),
    )
    const reference = drawn.segments.find((s) => s.kind === 'reference')!
    expectPoint(reference.from, 700, 1880)
    expectPoint(reference.to, 700, 1880 + Math.hypot(10, 60))
    expect(drawn.arc?.sweepDeg).toBeCloseTo(9.462, 3)
  })

  it('plumb: the offset from the plumb line, including the clinician’s shift', () => {
    const input = viewInput(
      'lateral_right',
      { TRAGUS: [560, 600], LM: [500, 1800] },
      { pxPerCm: 10, plumbOffsetPx: 10 },
    )
    const drawn = shapes('plumb_sag_tragus', 'R', input)
    const [offset, line] = drawn.segments
    expectPoint(offset!.from, 560, 600)
    expectPoint(offset!.to, 510, 600)
    expectPoint(line!.from, 510, 1800)
    expect(drawn.arc).toBeNull()
    expect(drawn.label.text).toBe('5.0 cm')
    expectPoint(drawn.label.at, 535, 600)
    expectPoint(drawn.label.direction, 0, -1)
  })

  it('distance: a segment with its label beside it', () => {
    const drawn = shapes(
      'viewing_distance',
      'R',
      viewInput('sit_right', { EYE: [400, 400], SCR_MID: [900, 400] }, { pxPerCm: 10 }),
    )
    expect(drawn.segments).toHaveLength(1)
    expect(drawn.label.text).toBe('50.0 cm')
    expectPoint(drawn.label.at, 650, 400)
    expectPoint(drawn.label.direction, 0, -1)
  })

  it('draws nothing without a value', () => {
    const input = viewInput('anterior', { EAR_R: [400, 700] })
    const result = computeMeasurement(measurementById('head_tilt'), null, input)
    expect(measurementShapes(result, input)).toBeNull()
    const uncalibrated = viewInput('lateral_right', { TRAGUS: [560, 600], LM: [500, 1800] })
    const plumb = computeMeasurement(measurementById('plumb_sag_tragus'), 'R', uncalibrated)
    expect(measurementShapes(plumb, uncalibrated)).toBeNull()
  })
})

/** Every landmark of the view at its template position; manual-only ones beside the body. */
function templateView(view: ViewId, rollCorrectionDeg: number): ViewInput {
  const size = { width: 1200, height: 1800 }
  const sign = VIEWS[view].defaultAnteriorSign ?? 1
  const extra: Readonly<Record<string, Point>> = {
    ASIS_S: { x: 600 + 60 * sign, y: 900 },
    PSIS_S: { x: 600 - 60 * sign, y: 880 },
    SCR_TOP: { x: 600 + 450 * sign, y: 420 },
    SCR_MID: { x: 600 + 460 * sign, y: 560 },
  }
  const landmarks: Landmark[] = VIEWS[view].landmarks.map((def) => {
    const p = templatePosition(view, def.id, size, sign) ?? extra[def.id]
    if (!p) throw new Error(`no position for ${def.id}`)
    return landmark(def.id, p.x, p.y)
  })
  return { view, ...size, landmarks, calibration: { rollCorrectionDeg, pxPerCm: 8 } }
}

describe('measurement drawings for every measurement', () => {
  for (const roll of [0, 3]) {
    it(`draw finite shapes whose arc matches the value (roll ${roll}°)`, () => {
      for (const protocol of PROTOCOL_IDS) {
        const views = PROTOCOLS[protocol].views.map((view) => templateView(view, roll))
        const byView = new Map(views.map((v) => [v.view, v]))
        const results = computeResults(protocol, views)
        for (const result of results) {
          expect(result.value, result.key).not.toBeNull()
          const def = measurementById(result.measurementId)
          const drawn = measurementShapes(result, byView.get(result.view)!)!
          expect(drawn.label.text, result.key).toBe(formatMagnitude(def, result.value!))
          const numbers = drawn.segments.flatMap((s) => [s.from.x, s.from.y, s.to.x, s.to.y])
          expect(numbers.every(Number.isFinite), result.key).toBe(true)
        }
        // Angles: the arc drawn is the angle measured.
        const angles = results.filter((r) => measurementById(r.measurementId).unit === 'deg')
        for (const result of angles) {
          const drawn = measurementShapes(result, byView.get(result.view)!)
          expect(drawn?.arc?.sweepDeg, result.key).toBeCloseTo(Math.abs(result.value!), 6)
        }
      }
    })
  }
})
