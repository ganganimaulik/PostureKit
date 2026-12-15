import { describe, expect, it } from 'vitest'
import { distance } from '../geometry/vector'
import { levelFrame } from '../geometry/frame'
import { keypoints } from '../test-helpers'
import type { Landmark, RawPose, ViewId } from '../types'
import {
  deriveAnteriorSign,
  ESTIMATOR,
  ESTIMATORS,
  finalizeBlockers,
  getLandmarkDefinition,
  initialLandmarks,
  keypointIndex,
  otherSide,
  PAIRED_KEYPOINTS,
  type PairedKeypoint,
  PROTOCOLS,
  requiredKeypoints,
  reviewView,
  templatePosition,
  viewsFor,
  VIEWS,
} from '.'

const SIZE = { width: 1000, height: 2000 }
const ALL_VIEWS = Object.keys(VIEWS) as ViewId[]

/** A standing figure facing the camera: subject's left on the image's right. */
const FRONT_POSE: RawPose = {
  model: 'test',
  keypoints: keypoints({
    0: [500, 150],
    7: [540, 160, 0.9], // left ear
    8: [460, 160, 0.8], // right ear
    11: [600, 300], // left shoulder
    12: [400, 300], // right shoulder
    23: [560, 900], // left hip
    24: [440, 900], // right hip
    25: [555, 1300], // left knee
    26: [445, 1300], // right knee
    27: [550, 1700], // left ankle
    28: [450, 1700], // right ankle
    29: [548, 1760], // left heel
    30: [452, 1760], // right heel
  }),
}

const byId = (landmarks: Landmark[]) => new Map(landmarks.map((l) => [l.id, l]))

describe('registry', () => {
  it('each view has unique landmark ids; manual landmarks are exactly the optional ones', () => {
    for (const view of Object.values(VIEWS)) {
      const ids = view.landmarks.map((l) => l.id)
      expect(new Set(ids).size, view.id).toBe(ids.length)
      for (const def of view.landmarks) {
        expect(def.init.kind === 'manual', `${view.id}.${def.id}`).toBe(!def.required)
        expect(def.hint.length, `${view.id}.${def.id} hint`).toBeGreaterThan(0)
      }
    }
  })

  it('lists the optional landmarks from the spec', () => {
    const optional = (view: ViewId) =>
      VIEWS[view].landmarks.filter((l) => !l.required).map((l) => l.id)
    expect(optional('lateral_right')).toEqual(['ASIS_S', 'PSIS_S'])
    expect(optional('sit_left')).toEqual(['SCR_TOP', 'SCR_MID'])
    expect(optional('anterior')).toEqual([])
    expect(VIEWS.posterior_feet.optional).toBe(true)
    expect(
      Object.values(VIEWS)
        .filter((v) => v.optional)
        .map((v) => v.id),
    ).toEqual(['posterior_feet'])
  })

  it('protocols list their views in capture order', () => {
    expect(viewsFor('standing').map((v) => v.id)).toEqual(PROTOCOLS.standing.views)
    expect(PROTOCOLS.sitting.views).toEqual(['sit_right', 'sit_left'])
    for (const view of viewsFor('sitting')) expect(view.protocol).toBe('sitting')
  })

  it('side views know their near side and default facing', () => {
    expect([VIEWS.lateral_right.nearSide, VIEWS.lateral_right.defaultAnteriorSign]).toEqual([
      'R',
      1,
    ])
    expect([VIEWS.lateral_left.nearSide, VIEWS.lateral_left.defaultAnteriorSign]).toEqual(['L', -1])
    expect([VIEWS.sit_right.nearSide, VIEWS.sit_right.defaultAnteriorSign]).toEqual(['R', 1])
    expect([VIEWS.sit_left.nearSide, VIEWS.sit_left.defaultAnteriorSign]).toEqual(['L', -1])
  })

  it('maps BlazePose keypoints: odd is left and even is right from 7 up', () => {
    for (const pair of Object.values(PAIRED_KEYPOINTS).filter((p) => p.L >= 7)) {
      expect(pair.L % 2).toBe(1)
      expect(pair.R).toBe(pair.L + 1)
    }
    // Eyes (2 / 5 and 3 / 6) are the exception below 7.
    expect(PAIRED_KEYPOINTS.eye).toEqual({ L: 2, R: 5 })
    expect(keypointIndex('eyeOuter', 'R')).toBe(6)
    expect(keypointIndex('eyeOuter', 'L')).toBe(3)
    expect(otherSide('R')).toBe('L')
    expect(otherSide('L')).toBe('R')
  })

  it('looks up landmark definitions', () => {
    expect(getLandmarkDefinition('anterior', 'TT_L')?.label).toBe('Left tibial tuberosity')
    expect(getLandmarkDefinition('anterior', 'NOPE')).toBeUndefined()
  })

  it('every auto-placed landmark has a template in both facing directions; manual ones do not', () => {
    const entries = ALL_VIEWS.flatMap((view) =>
      VIEWS[view].landmarks.flatMap((def) =>
        ([1, -1] as const).map((sign) => ({
          name: `${view}.${def.id}`,
          manual: def.init.kind === 'manual',
          p: templatePosition(view, def.id, SIZE, sign),
        })),
      ),
    )
    for (const { name, p } of entries.filter((e) => e.manual)) expect(p, name).toBeNull()
    for (const { name, p } of entries.filter((e) => !e.manual)) {
      expect(p, name).not.toBeNull()
      expect(p?.x, name).toBeGreaterThan(0)
      expect(p?.x, name).toBeLessThan(SIZE.width)
      expect(p?.y, name).toBeGreaterThan(0)
      expect(p?.y, name).toBeLessThan(SIZE.height)
    }
    expect(templatePosition('posterior_feet', 'TOE_R', SIZE, 1)).toBeNull()
    expect(templatePosition('posterior_feet', 'CALF', SIZE, 1)).toBeNull()
  })
})

describe('initialLandmarks', () => {
  it('anterior: AI keypoints map with confidence; ASIS and TT are estimated', () => {
    const landmarks = byId(initialLandmarks('anterior', FRONT_POSE, SIZE))
    expect(landmarks.get('EAR_R')).toEqual({
      id: 'EAR_R',
      x: 460,
      y: 160,
      source: 'ai',
      confirmed: true,
      confidence: 0.8,
    })
    expect(landmarks.get('EAR_L')).toMatchObject({ x: 540, source: 'ai', confidence: 0.9 })
    expect(landmarks.get('ACR_R')).toMatchObject({ x: 400, y: 300, source: 'ai' })
    expect(landmarks.get('PAT_L')).toMatchObject({ x: 555, y: 1300, source: 'ai' })
    expect(landmarks.get('ANK_R')).toMatchObject({ x: 450, y: 1700, source: 'ai' })

    // ASIS_R: right hip moved up by 10 % of the right hip-to-shoulder distance.
    const hipToShoulder = distance({ x: 440, y: 900 }, { x: 400, y: 300 })
    const asis = landmarks.get('ASIS_R')
    expect(asis).toMatchObject({ source: 'estimated', confirmed: true })
    expect(asis?.x).toBeCloseTo(440, 9)
    expect(asis?.y).toBeCloseTo(900 - ESTIMATOR.asisUp * hipToShoulder, 9)
    expect(asis?.confidence).toBeUndefined()

    // TT_L: PAT + 0.12 × (ankle − knee).
    const tt = landmarks.get('TT_L')
    expect(tt?.x).toBeCloseTo(555 + 0.12 * (550 - 555), 9)
    expect(tt?.y).toBeCloseTo(1300 + 0.12 * 400, 9)
    expect(landmarks.size).toBe(VIEWS.anterior.landmarks.length)
  })

  it('posterior: C7 above the shoulder midpoint; PSIS moved up and toward the midline', () => {
    const back: RawPose = {
      model: 'test',
      keypoints: keypoints({
        11: [400, 300], // left shoulder on the image's left
        12: [600, 300],
        23: [440, 900],
        24: [560, 900],
        29: [452, 1760],
        30: [548, 1760],
      }),
    }
    const landmarks = byId(initialLandmarks('posterior', back, SIZE))
    expect(landmarks.get('ACR_R')).toMatchObject({ x: 600, source: 'ai' })
    expect(landmarks.get('HEEL_L')).toMatchObject({ x: 452, y: 1760, source: 'ai' })

    const c7 = landmarks.get('C7')
    expect(c7?.x).toBeCloseTo(500, 9)
    expect(c7?.y).toBeCloseTo(300 - 0.15 * 200, 9)

    const psis = landmarks.get('PSIS_R')
    const up = 0.1 * distance({ x: 560, y: 900 }, { x: 600, y: 300 })
    expect(psis?.x).toBeCloseTo(560 + 0.25 * (500 - 560), 9)
    expect(psis?.y).toBeCloseTo(900 - up, 9)
  })

  it('heel close-up: all estimated from heel/ankle/knee keypoints; CALF uses 15 cm when calibrated', () => {
    const feet: RawPose = {
      model: 'test',
      keypoints: keypoints({
        25: [300, 300], // left knee
        27: [320, 1300], // left ankle
        29: [330, 1600], // left heel
        26: [700, 300],
        28: [680, 1300],
        30: [670, 1600],
      }),
    }
    const plain = byId(initialLandmarks('posterior_feet', feet, SIZE))
    expect([...plain.values()].every((l) => l.source === 'estimated')).toBe(true)
    expect(plain.get('HEEL_L')).toMatchObject({ x: 330, y: 1600 })
    expect(plain.get('ACH_MID_L')).toMatchObject({ x: 330, y: 1300 })
    expect(plain.get('ACH_INS_L')?.y).toBeCloseTo(1450, 9)
    const kneeToAnkle = distance({ x: 300, y: 300 }, { x: 320, y: 1300 })
    expect(plain.get('CALF_L')?.y).toBeCloseTo(1300 - 0.35 * kneeToAnkle, 9)

    const calibrated = byId(initialLandmarks('posterior_feet', feet, { ...SIZE, pxPerCm: 20 }))
    expect(calibrated.get('CALF_R')).toMatchObject({ x: 670 })
    expect(calibrated.get('CALF_R')?.y).toBeCloseTo(1300 - 15 * 20, 9)
  })

  it('side views use the near side and put C7 posterior to the shoulder', () => {
    const side: RawPose = {
      model: 'test',
      keypoints: keypoints({
        7: [300, 200],
        8: [520, 200],
        11: [280, 400],
        12: [500, 400],
        24: [505, 1000],
        26: [515, 1400],
        28: [500, 1800],
      }),
    }
    const right = byId(initialLandmarks('lateral_right', side, SIZE))
    expect(right.get('TRAGUS')).toMatchObject({ x: 520, y: 200, source: 'ai' })
    expect(right.get('HH')).toMatchObject({ x: 500, y: 400 })
    expect(right.get('GT')).toMatchObject({ x: 505 })
    expect(right.get('LFE')).toMatchObject({ x: 515 })
    expect(right.get('LM')).toMatchObject({ x: 500 })
    expect(right.has('ASIS_S')).toBe(false)
    expect(right.has('PSIS_S')).toBe(false)

    // Facing image-right: posterior is -x. 25 % of the shoulder-to-ear distance (206.0 px).
    const shoulderToEar = distance({ x: 500, y: 400 }, { x: 520, y: 200 })
    const c7 = right.get('C7')
    expect(c7?.x).toBeCloseTo(500 - 0.25 * shoulderToEar, 9)
    expect(c7?.y).toBeCloseTo(400 - 0.3 * 200, 9)

    // Facing image-left flips the posterior direction.
    const flipped = byId(initialLandmarks('lateral_right', side, { ...SIZE, anteriorSign: -1 }))
    expect(flipped.get('C7')?.x).toBeCloseTo(500 + 0.25 * shoulderToEar, 9)

    // The left view defaults to the left keypoints; post-processing can override the near side.
    const left = byId(initialLandmarks('lateral_left', side, SIZE))
    expect(left.get('TRAGUS')).toMatchObject({ x: 300 })
    const swapped = byId(initialLandmarks('lateral_left', side, { ...SIZE, nearSide: 'R' }))
    expect(swapped.get('TRAGUS')).toMatchObject({ x: 520 })
  })

  it('sitting maps the outer eye corner, elbow and wrist; screen landmarks stay manual', () => {
    const sitting: RawPose = {
      model: 'test',
      keypoints: keypoints({
        3: [310, 180],
        6: [560, 180],
        13: [300, 900],
        14: [540, 900],
        15: [290, 1000],
        16: [700, 1000],
      }),
    }
    const right = byId(initialLandmarks('sit_right', sitting, SIZE))
    expect(right.get('EYE')).toMatchObject({ x: 560, source: 'ai' })
    expect(right.get('ELB')).toMatchObject({ x: 540 })
    expect(right.get('WRS')).toMatchObject({ x: 700 })
    expect(right.has('SCR_MID')).toBe(false)
    expect(byId(initialLandmarks('sit_left', sitting, SIZE)).get('EYE')).toMatchObject({ x: 310 })
  })

  it('estimates "up" along the roll-corrected vertical', () => {
    const roll = 10
    const landmarks = byId(
      initialLandmarks('anterior', FRONT_POSE, { ...SIZE, rollCorrectionDeg: roll }),
    )
    const frame = levelFrame(SIZE, roll)
    const hip = frame.toLevel({ x: 440, y: 900 })
    const asis = frame.toLevel(landmarks.get('ASIS_R') ?? { x: 0, y: 0 })
    expect(asis.x).toBeCloseTo(hip.x, 9)
    expect(asis.y).toBeGreaterThan(hip.y)
  })

  it('without a pose, places every auto landmark from the template (all estimated)', () => {
    const feet = initialLandmarks('posterior_feet', null, SIZE)
    expect(feet).toHaveLength(8)
    expect(feet.every((l) => l.source === 'estimated' && l.confirmed)).toBe(true)
    // docs/SPEC.md §8.1: left leg at 35 % of the width, right at 65 %; heights 20/55/65/85 %.
    const feetById = byId(feet)
    expect(feetById.get('CALF_L')).toMatchObject({ x: 350, y: 400 })
    expect(feetById.get('ACH_MID_R')).toMatchObject({ x: 650, y: 1100 })
    expect(feetById.get('ACH_INS_L')).toMatchObject({ x: 350, y: 1300 })
    expect(feetById.get('HEEL_R')).toMatchObject({ x: 650, y: 1700 })

    const lateral = initialLandmarks('lateral_left', null, SIZE)
    expect(lateral.map((l) => l.id)).toEqual(['TRAGUS', 'C7', 'HH', 'GT', 'LFE', 'LM'])
    const sitting = byId(initialLandmarks('sit_left', null, SIZE))
    // Facing image-left mirrors the sitting template.
    expect(sitting.get('EYE')?.x).toBeCloseTo((1 - 0.44) * SIZE.width, 9)
  })

  it('falls back to the template for landmarks whose keypoints are missing', () => {
    const partial: RawPose = { model: 'test', keypoints: FRONT_POSE.keypoints.slice(0, 13) }
    const landmarks = byId(initialLandmarks('anterior', partial, SIZE))
    expect(landmarks.get('ACR_R')?.source).toBe('ai') // keypoint 12 is present
    expect(landmarks.get('PAT_R')?.source).toBe('estimated') // keypoint 26 is not
    expect(landmarks.get('ASIS_R')).toMatchObject(
      templatePosition('anterior', 'ASIS_R', SIZE, 1) ?? {},
    )
  })
})

describe('estimators', () => {
  it('return null when a keypoint they need is missing', () => {
    const names = Object.keys(PAIRED_KEYPOINTS) as PairedKeypoint[]
    for (const [id, estimate] of Object.entries(ESTIMATORS)) {
      expect(estimate({ kp: () => null, side: 'R', anteriorSign: 1 }), id).toBeNull()
      for (const missing of names) {
        for (const missingSide of ['R', 'L'] as const) {
          const result = estimate({
            kp: (name, side) =>
              name === missing && side === missingSide
                ? null
                : { x: side === 'R' ? 10 : -10, y: 5 },
            side: 'L',
            anteriorSign: -1,
          })
          expect(result === null || Number.isFinite(result.x), id).toBe(true)
        }
      }
    }
  })
})

describe('requiredKeypoints', () => {
  it('lists the keypoints behind each view’s required landmarks', () => {
    // Ears, shoulders, hips (ASIS), knees (PAT, TT), ankles (TT, ANK).
    expect(requiredKeypoints('anterior')).toEqual([7, 8, 11, 12, 23, 24, 25, 26, 27, 28])
    // Shoulders (ACR, C7), hips (PSIS), heels.
    expect(requiredKeypoints('posterior')).toEqual([11, 12, 23, 24, 29, 30])
    // Heel close-up estimators read knees, ankles and heels.
    expect(requiredKeypoints('posterior_feet')).toEqual([25, 26, 27, 28, 29, 30])
  })

  it('uses the near side for side views, and skips manual landmarks', () => {
    expect(requiredKeypoints('lateral_right')).toEqual([8, 12, 24, 26, 28])
    expect(requiredKeypoints('lateral_left')).toEqual([7, 11, 23, 25, 27])
    expect(requiredKeypoints('lateral_right', 'L')).toEqual([7, 11, 23, 25, 27])
    expect(requiredKeypoints('sit_right')).toEqual([6, 8, 12, 14, 16, 24, 26, 28])
  })

  it('every view has a positioning instruction', () => {
    for (const view of Object.values(VIEWS))
      expect(view.instruction.length, view.id).toBeGreaterThan(10)
  })
})

describe('deriveAnteriorSign', () => {
  it('uses nose − ear, then toe − heel, then the view default', () => {
    expect(deriveAnteriorSign(keypoints({ 0: [440, 560], 8: [460, 550] }), 'R', 1)).toBe(-1)
    expect(deriveAnteriorSign(keypoints({ 0: [480, 560], 7: [460, 550] }), 'L', -1)).toBe(1)
    // Ear hidden: fall back to the foot.
    const foot = keypoints({ 0: [480, 560], 8: [460, 550, 0.2], 30: [500, 1800], 32: [440, 1810] })
    expect(deriveAnteriorSign(foot, 'R', 1)).toBe(-1)
    // Nose level with the ear and no usable foot: the view default.
    expect(deriveAnteriorSign(keypoints({ 0: [460, 560], 8: [460, 550] }), 'R', 1)).toBe(1)
    expect(deriveAnteriorSign(keypoints({}), 'L', -1)).toBe(-1)
    expect(deriveAnteriorSign([], 'R', 1)).toBe(1)
  })
})

describe('view review and finalize', () => {
  const confirmedAll = (view: ViewId): Landmark[] =>
    VIEWS[view].landmarks
      .filter((l) => l.required)
      .map((l) => ({ id: l.id, x: 1, y: 1, source: 'manual', confirmed: true }))

  it('a view is complete when every required landmark is placed, even in older drafts', () => {
    expect(reviewView('lateral_right', confirmedAll('lateral_right'))).toEqual({
      complete: true,
      toReview: [],
    })
    const unconfirmed = confirmedAll('anterior').map((l) =>
      l.id === 'TT_L' ? { ...l, confirmed: false } : l,
    )
    expect(reviewView('anterior', unconfirmed).complete).toBe(true)
    const missing = unconfirmed.filter((l) => l.id !== 'EAR_R')
    expect(reviewView('anterior', missing)).toEqual({
      complete: false,
      toReview: ['EAR_R'],
    })
  })

  it('finalize needs each required view captured or excluded, and included views complete', () => {
    expect(finalizeBlockers('sitting', [])).toEqual([
      { view: 'sit_right', reason: 'not-captured' },
      { view: 'sit_left', reason: 'not-captured' },
    ])
    const standing = (['anterior', 'posterior', 'lateral_right', 'lateral_left'] as const).map(
      (view) => ({ view, landmarks: confirmedAll(view) }),
    )
    // The heel close-up is optional.
    expect(finalizeBlockers('standing', standing)).toEqual([])

    const withFeet = [...standing, { view: 'posterior_feet' as const, landmarks: [] }]
    expect(finalizeBlockers('standing', withFeet)).toEqual([
      {
        view: 'posterior_feet',
        reason: 'missing-landmarks',
        landmarks: VIEWS.posterior_feet.landmarks.map((l) => l.id),
      },
    ])
    const excluded = [
      ...standing.filter((v) => v.view !== 'lateral_left'),
      { view: 'lateral_left' as const, landmarks: [], excluded: true },
    ]
    expect(finalizeBlockers('standing', excluded)).toEqual([])
  })
})
