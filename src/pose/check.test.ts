import { describe, expect, it } from 'vitest'
import type { RawPose, ViewId } from '@/core'
import { checkCapture, keypointName } from './check'
import { FAKE_POSES } from './fixtures'
import { postprocessPose } from './postprocess'

const SIZE = { width: 1000, height: 1500 }

function pose(
  view: keyof typeof FAKE_POSES,
  edit?: (keypoints: RawPose['keypoints']) => void,
): RawPose {
  const points = FAKE_POSES[view]
  if (!points) throw new Error(`no fixture for ${view}`)
  const keypoints = points.map(([x, y, visibility]) => ({
    x: x * SIZE.width,
    y: y * SIZE.height,
    visibility,
  }))
  edit?.(keypoints)
  return { model: 'test', keypoints }
}

const codes = (view: ViewId, poses: RawPose[], size = SIZE) =>
  checkCapture(view, postprocessPose(view, poses, size), size).map((w) => w.code)

describe('checkCapture', () => {
  it('passes the fixture poses for every view', () => {
    for (const view of [
      'anterior',
      'posterior',
      'lateral_right',
      'lateral_left',
      'sit_right',
      'sit_left',
    ] as const) {
      expect(codes(view, [pose(view)]), view).toEqual([])
    }
  })

  it('reports when nobody is found, with heel close-up wording', () => {
    const [body] = checkCapture('anterior', postprocessPose('anterior', [], SIZE), SIZE)
    expect(body?.code).toBe('no-person')
    const [feet] = checkCapture('posterior_feet', postprocessPose('posterior_feet', [], SIZE), SIZE)
    expect(feet?.message).toMatch(/legs weren't found/)
  })

  it('warns about a second person', () => {
    const smaller = pose('anterior', (k) => k.forEach((p) => ((p.x *= 0.5), (p.y *= 0.5))))
    expect(codes('anterior', [pose('anterior'), smaller])).toContain('multiple-people')
  })

  it('asks whether a side view is the right one', () => {
    const [warning] = checkCapture(
      'lateral_right',
      postprocessPose('lateral_right', [pose('lateral_left')], SIZE),
      SIZE,
    )
    expect(warning).toEqual({
      code: 'wrong-view',
      message: "Is this the correct view? The patient's left side seems to face the camera.",
    })
  })

  it('flags cut-off feet and hard-to-see keypoints by name', () => {
    const cutOff = pose('anterior', (k) => {
      for (const i of [27, 28, 29, 30, 31, 32])
        k[i] = { x: k[i]!.x, y: SIZE.height + 50, visibility: 0.2 }
    })
    const warnings = checkCapture('anterior', postprocessPose('anterior', [cutOff], SIZE), SIZE)
    expect(warnings.map((w) => w.code)).toEqual(
      expect.arrayContaining(['cut-off', 'low-visibility']),
    )
    expect(warnings.find((w) => w.code === 'low-visibility')?.message).toBe(
      'Hard to see: left ankle, right ankle. Check clothing, lighting and that nothing blocks them.',
    )
  })

  it('checks the body fills 60–90 % of the frame height', () => {
    const tall = { width: 1000, height: 3000 }
    expect(codes('anterior', [pose('anterior')], tall)).toContain('too-small')
    const stretched = pose('anterior', (k) => k.forEach((p) => (p.y = 750 + (p.y - 750) * 1.3)))
    expect(codes('anterior', [stretched])).toContain('too-large')
  })

  it('counts keypoints hidden under a desk toward the body height', () => {
    const feetHidden = pose('sit_right', (k) => {
      for (const i of [27, 28, 29, 30, 31, 32]) k[i] = { ...k[i]!, visibility: 0.1 }
    })
    expect(codes('sit_right', [feetHidden])).not.toContain('too-small')
  })

  it('warns when a side view is not side-on', () => {
    expect(codes('lateral_right', [pose('anterior')])).toContain('not-side-on')
  })

  it('measures the torso along the trunk, so leaning forward is still side-on', () => {
    // Shoulders 40° forward of the hips and a third of the torso apart: side-on enough, but the
    // vertical torso height alone would make the shoulders look too wide.
    const leaning = pose('sit_right', (k) => {
      const hipX = (k[23]!.x + k[24]!.x) / 2
      const hipY = (k[23]!.y + k[24]!.y) / 2
      const torso = hipY - (k[11]!.y + k[12]!.y) / 2
      const lean = (40 * Math.PI) / 180
      for (const [i, offset] of [
        [11, -1],
        [12, 1],
      ] as const) {
        k[i] = {
          ...k[i]!,
          x: hipX + torso * Math.sin(lean) + (offset * torso) / 6,
          y: hipY - torso * Math.cos(lean),
        }
      }
    })
    expect(codes('sit_right', [leaning])).not.toContain('not-side-on')
  })

  it('names keypoints', () => {
    expect(keypointName(0)).toBe('nose')
    expect(keypointName(31)).toBe('left toes')
    expect(keypointName(6)).toBe('right outer eye corner')
    expect(keypointName(17)).toBe('keypoint 17')
  })
})
