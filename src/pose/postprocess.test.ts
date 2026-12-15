import { describe, expect, it } from 'vitest'
import type { Landmark, RawPose } from '@/core'
import { FAKE_POSES } from './fixtures'
import { ALL_PAIRS } from './pairs'
import {
  chooseNearSide,
  fixLeftRight,
  mergeRerun,
  postprocessPose,
  swapLeftRight,
} from './postprocess'

const SIZE = { width: 1000, height: 1500 }

function fixture(view: keyof typeof FAKE_POSES, scale = 1): RawPose {
  const points = FAKE_POSES[view]
  if (!points) throw new Error(`no fixture for ${view}`)
  return {
    model: 'test',
    keypoints: points.map(([x, y, visibility]) => ({
      x: x * SIZE.width * scale,
      y: y * SIZE.height * scale,
      visibility,
    })),
  }
}

const byId = (landmarks: Landmark[]) => new Map(landmarks.map((l) => [l.id, l]))

describe('left/right sanity', () => {
  it('keeps correctly labelled front and back poses', () => {
    expect(fixLeftRight('anterior', fixture('anterior')).swapped).toBe(false)
    expect(fixLeftRight('posterior', fixture('posterior')).swapped).toBe(false)
  })

  it('swaps every pair when most of them are on the wrong side', () => {
    const mixedUp = swapLeftRight(fixture('anterior'))
    const { pose, swapped } = fixLeftRight('anterior', mixedUp)
    expect(swapped).toBe(true)
    expect(pose.keypoints).toEqual(fixture('anterior').keypoints)
    // From behind (and in the heel close-up) the subject's left belongs on the image's left.
    expect(fixLeftRight('posterior', fixture('anterior')).swapped).toBe(true)
    expect(fixLeftRight('posterior_feet', fixture('anterior')).swapped).toBe(true)
  })

  it('does not swap side views, or when only half the pairs disagree', () => {
    expect(fixLeftRight('lateral_right', swapLeftRight(fixture('lateral_right'))).swapped).toBe(
      false,
    )
    const half = fixture('anterior')
    const keypoints = [...half.keypoints]
    // Swap shoulders and hips only (2 of the 4 sanity pairs).
    for (const [l, r] of [
      [11, 12],
      [23, 24],
    ] as const) {
      ;[keypoints[l], keypoints[r]] = [keypoints[r]!, keypoints[l]!]
    }
    expect(fixLeftRight('anterior', { ...half, keypoints }).swapped).toBe(false)
  })

  it('swapLeftRight swaps every pair, including eyes, mouth and hands', () => {
    const pose = fixture('anterior')
    const swapped = swapLeftRight(pose)
    for (const [l, r] of ALL_PAIRS) expect(swapped.keypoints[l]).toEqual(pose.keypoints[r])
    expect(swapped.keypoints[0]).toEqual(pose.keypoints[0])
  })
})

describe('near side', () => {
  it('uses the side the view names when it is visible', () => {
    expect(chooseNearSide('lateral_right', fixture('lateral_right'))).toEqual({
      side: 'R',
      mismatch: false,
    })
    expect(chooseNearSide('sit_left', fixture('sit_left'))).toEqual({ side: 'L', mismatch: false })
  })

  it('switches side and flags the view when the other side is clearly more visible', () => {
    expect(chooseNearSide('lateral_right', fixture('lateral_left'))).toEqual({
      side: 'L',
      mismatch: true,
    })
  })
})

describe('postprocessPose', () => {
  it('maps a front pose to landmarks in image px', () => {
    const result = postprocessPose('anterior', [fixture('anterior')], SIZE)
    expect(result).toMatchObject({ personCount: 1, swappedSides: false, nearSideMismatch: false })
    expect(result.calibration).toEqual({ rollCorrectionDeg: 0 })
    const landmarks = byId(result.landmarks)
    // The subject's right ear (keypoint 8) is on the image's left.
    expect(landmarks.get('EAR_R')).toMatchObject({
      x: 465,
      y: 202.5,
      source: 'ai',
      confidence: 0.95,
    })
    expect(landmarks.get('ASIS_L')?.source).toBe('estimated')
    expect(result.landmarks).toHaveLength(12)
  })

  it('derives the facing direction for side views', () => {
    expect(
      postprocessPose('lateral_right', [fixture('lateral_right')], SIZE).calibration.anteriorSign,
    ).toBe(1)
    expect(
      postprocessPose('lateral_left', [fixture('lateral_left')], SIZE).calibration.anteriorSign,
    ).toBe(-1)
    expect(postprocessPose('sit_left', [fixture('sit_left')], SIZE).nearSide).toBe('L')
  })

  it('uses the largest person and counts everyone', () => {
    const small = fixture('anterior', 0.4)
    const result = postprocessPose('anterior', [small, fixture('anterior')], SIZE)
    expect(result.personCount).toBe(2)
    expect(result.pose).toEqual(fixture('anterior'))
  })

  it('places every landmark from the template when nobody is found', () => {
    const result = postprocessPose('lateral_left', [], SIZE)
    expect(result).toMatchObject({ pose: null, personCount: 0 })
    expect(result.calibration).toEqual({ rollCorrectionDeg: 0, anteriorSign: -1 })
    expect(result.landmarks.every((l) => l.source === 'estimated')).toBe(true)
    expect(postprocessPose('posterior_feet', [], SIZE).landmarks).toHaveLength(8)
  })
})

describe('mergeRerun', () => {
  const lm = (id: string, x: number, manual: boolean): Landmark => ({
    id,
    x,
    y: 0,
    source: manual ? 'manual' : 'ai',
    confirmed: true,
  })

  it('refreshes automatic placements and preserves manual edits', () => {
    const existing = [lm('A', 1, true), lm('B', 2, false), lm('C', 3, false)]
    const fresh = [lm('A', 10, false), lm('B', 20, false), lm('D', 40, false)]
    expect(mergeRerun(existing, fresh)).toEqual([
      lm('A', 1, true),
      lm('B', 20, false),
      lm('C', 3, false),
      lm('D', 40, false),
    ])
  })
})
