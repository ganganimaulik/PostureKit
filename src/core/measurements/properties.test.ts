// Property tests, docs/SPEC.md §8.6: rotating every point and the vertical reference by the same
// angle leaves every measurement unchanged; mirroring an image horizontally (labels unchanged)
// leaves levelDiff and every unsigned angle unchanged. Scenes are template positions with
// seeded random jitter, so the geometry stays plausible and the tests are reproducible.

import { describe, expect, it } from 'vitest'
import { rollFromVerticalReference } from '../geometry/frame'
import { rotateCCW } from '../geometry/vector'
import { templatePosition } from '../protocols/templates'
import { PROTOCOLS, VIEWS } from '../protocols/views'
import { landmark, seededRandom } from '../test-helpers'
import type { Point, Protocol } from '../types'
import { computeResults, type ViewInput } from './engine'
import type { MeasurementResult } from './types'

const SIZE = { width: 1200, height: 1600 }
const RUNS = 40

/** Plausible spots for the manual-only landmarks (image fractions, patient facing image-right). */
const MANUAL_SPOTS: Readonly<Record<string, readonly [number, number]>> = {
  ASIS_S: [0.54, 0.47],
  PSIS_S: [0.45, 0.45],
  SCR_TOP: [0.82, 0.14],
  SCR_MID: [0.82, 0.24],
}

interface Scene {
  views: ViewInput[]
  reference: readonly [Point, Point]
}

function randomScene(protocol: Protocol, seed: number): Scene {
  const rand = seededRandom(seed)
  const jitter = () => (rand() - 0.5) * 60
  // A near-vertical reference (up to about ±8°).
  const a = { x: 500 + rand() * 200, y: 1500 }
  const reference = [a, { x: a.x + (rand() - 0.5) * 360, y: 200 }] as const
  const rollCorrectionDeg = rollFromVerticalReference(reference[0], reference[1])

  const views = PROTOCOLS[protocol].views.map((viewId): ViewInput => {
    const anteriorSign = rand() < 0.5 ? 1 : -1
    const landmarks = VIEWS[viewId].landmarks.map((def) => {
      const spot = MANUAL_SPOTS[def.id]
      const base = templatePosition(viewId, def.id, SIZE, anteriorSign) ?? {
        x: (anteriorSign === 1 ? (spot?.[0] ?? 0.5) : 1 - (spot?.[0] ?? 0.5)) * SIZE.width,
        y: (spot?.[1] ?? 0.5) * SIZE.height,
      }
      return landmark(def.id, base.x + jitter(), base.y + jitter())
    })
    return {
      view: viewId,
      ...SIZE,
      landmarks,
      calibration: {
        rollCorrectionDeg,
        anteriorSign,
        pxPerCm: 2 + rand() * 8,
        plumbOffsetPx: (rand() - 0.5) * 40,
      },
    }
  })
  return { views, reference }
}

/** Applies an image-space transform to every landmark and the vertical reference. */
function transformScene(
  scene: Scene,
  transform: (p: Point) => Point,
  calibration: (view: ViewInput) => Partial<ViewInput['calibration']> = () => ({}),
): ViewInput[] {
  const [a, b] = scene.reference.map(transform) as [Point, Point]
  const rollCorrectionDeg = rollFromVerticalReference(a, b)
  return scene.views.map((view) => ({
    ...view,
    landmarks: view.landmarks.map((l) => ({ ...l, ...transform(l) })),
    calibration: { ...view.calibration, rollCorrectionDeg, ...calibration(view) },
  }))
}

const byKey = (results: MeasurementResult[]) => new Map(results.map((r) => [r.key, r]))

function expectSameValues(
  before: MeasurementResult[],
  after: MeasurementResult[],
  keys: (key: string) => boolean = () => true,
  sign = 1,
) {
  const afterByKey = byKey(after)
  let compared = 0
  for (const result of before) {
    if (!keys(result.key)) continue
    const other = afterByKey.get(result.key)
    expect(other?.reason, result.key).toBe(result.reason)
    if (result.value === null || other?.value == null) continue
    expect(other.value * sign, result.key).toBeCloseTo(result.value, 6)
    compared++
  }
  expect(compared).toBeGreaterThan(0)
}

const PROTOCOL_IDS: Protocol[] = ['standing', 'sitting']

describe('rotation invariance', () => {
  it.each(PROTOCOL_IDS)(
    'rotating all points and the vertical reference leaves every %s measurement unchanged',
    (protocol) => {
      for (let seed = 1; seed <= RUNS; seed++) {
        const scene = randomScene(protocol, seed)
        const rand = seededRandom(seed * 7919)
        const angle = (rand() - 0.5) * 60 // ±30°
        const pivot = { x: rand() * SIZE.width, y: rand() * SIZE.height }
        const rotate = (p: Point): Point => {
          const q = rotateCCW({ x: p.x - pivot.x, y: pivot.y - p.y }, angle)
          return { x: pivot.x + q.x, y: pivot.y - q.y }
        }
        const results = computeResults(protocol, scene.views)
        expect(results.every((r) => r.value !== null)).toBe(true)
        expectSameValues(results, computeResults(protocol, transformScene(scene, rotate)))
      }
    },
  )
})

describe('mirror invariance', () => {
  const mirror = (p: Point): Point => ({ x: SIZE.width - p.x, y: p.y })
  // The plumb line's drag offset is horizontal, so it mirrors with the image.
  const mirrorOffset = (view: ViewInput) => ({
    plumbOffsetPx: -(view.calibration.plumbOffsetPx ?? 0),
  })

  // levelDiff measurements and unsigned angles (plus distances), per the spec.
  const INVARIANT = new Set([
    'head_tilt',
    'shoulder_level_ant',
    'shoulder_level_post',
    'pelvic_level_ant',
    'pelvic_level_post',
    'q_angle_r',
    'q_angle_l',
    'pelvic_tilt_r',
    'pelvic_tilt_l',
    'trunk_thigh_r',
    'trunk_thigh_l',
    'knee_angle_r',
    'knee_angle_l',
    'elbow_angle_r',
    'elbow_angle_l',
    'thigh_angle_r',
    'thigh_angle_l',
    'forearm_angle_r',
    'forearm_angle_l',
    'viewing_angle_r',
    'viewing_angle_l',
    'screen_top_angle_r',
    'screen_top_angle_l',
    'viewing_distance_r',
    'viewing_distance_l',
  ])

  it.each(PROTOCOL_IDS)(
    'mirroring leaves levelDiff and unsigned angles unchanged (%s)',
    (protocol) => {
      for (let seed = 1; seed <= RUNS; seed++) {
        const scene = randomScene(protocol, seed)
        expectSameValues(
          computeResults(protocol, scene.views),
          computeResults(protocol, transformScene(scene, mirror)),
          (key) => INVARIANT.has(key),
        )
      }
    },
  )

  it('knee_sagittal keeps its magnitude when mirrored', () => {
    for (let seed = 1; seed <= RUNS; seed++) {
      const scene = randomScene('standing', seed)
      const before = byKey(computeResults('standing', scene.views))
      const after = byKey(computeResults('standing', transformScene(scene, mirror)))
      for (const key of ['knee_sagittal_r', 'knee_sagittal_l']) {
        expect(Math.abs(after.get(key)?.value ?? Number.NaN)).toBeCloseTo(
          Math.abs(before.get(key)?.value ?? Number.NaN),
          6,
        )
      }
    }
  })

  it.each(PROTOCOL_IDS)(
    'mirroring with the facing direction flipped leaves every side-view measurement unchanged (%s)',
    (protocol) => {
      const sideViews = new Set(['lateral_right', 'lateral_left', 'sit_right', 'sit_left'])
      for (let seed = 1; seed <= RUNS; seed++) {
        const scene = randomScene(protocol, seed)
        const flipped = transformScene(scene, mirror, (view) => ({
          ...mirrorOffset(view),
          anteriorSign: view.calibration.anteriorSign === 1 ? -1 : 1,
        }))
        const before = computeResults(protocol, scene.views)
        const sideKeys = new Set(before.filter((r) => sideViews.has(r.view)).map((r) => r.key))
        expectSameValues(before, computeResults(protocol, flipped), (key) => sideKeys.has(key))
      }
    },
  )

  it('sideways and heel measurements change sign when mirrored', () => {
    const SIGNED = new Set([
      'trunk_shift_ant',
      'spinal_alignment',
      'plumb_ant_head',
      'plumb_ant_shoulders',
      'plumb_ant_pelvis',
      'plumb_post_c7',
      'plumb_post_shoulders',
      'plumb_post_pelvis',
      'rearfoot_r',
      'rearfoot_l',
      'calcaneal_vertical_r',
      'calcaneal_vertical_l',
    ])
    for (let seed = 1; seed <= RUNS; seed++) {
      const scene = randomScene('standing', seed)
      expectSameValues(
        computeResults('standing', scene.views),
        computeResults('standing', transformScene(scene, mirror, mirrorOffset)),
        (key) => SIGNED.has(key),
        -1,
      )
    }
  })
})
