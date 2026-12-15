import { describe, expect, it } from 'vitest'
import { PROTOCOLS, type ViewId } from '@/core'
import { FAKE_POSES } from '@/pose/fixtures'
import { detectView, stableView } from './detect-view'

const size = { width: 600, height: 900 }
function pose(id: ViewId) {
  return {
    model: 'test',
    keypoints: FAKE_POSES[id]!.map(([x, y, visibility]) => ({
      x: x * size.width,
      y: y * size.height,
      visibility,
    })),
  }
}

describe('automatic live position', () => {
  it.each(PROTOCOLS.combined.views.filter((v) => v !== 'posterior_feet'))(
    'recognizes %s before view-specific correction',
    (id) => {
      expect(detectView([pose(id)], size)).toBe(id)
    },
  )
  it('declines missing, obscured, ambiguous or multiple subjects', () => {
    const front = pose('anterior')
    expect(detectView([], size)).toBeUndefined()
    expect(detectView([front, front], size)).toBeUndefined()
    front.keypoints[11]!.visibility = 0.05
    expect(detectView([front], size)).toBeUndefined()
    const side = pose('lateral_right')
    side.keypoints[0]!.x = 0
    expect(detectView([side], size)).toBeUndefined()
  })
  it('requires a second of continuous agreement and releases immediately on change or stall', () => {
    const track = stableView()
    expect(track('anterior', 0)).toBeUndefined()
    expect(track('anterior', 500)).toBeUndefined()
    expect(track('anterior', 1000)).toBe('anterior')
    expect(track('posterior', 1100)).toBeUndefined()
    expect(track(undefined, 1200)).toBeUndefined()
    expect(track('posterior', 1600)).toBeUndefined()
    expect(track('posterior', 2100)).toBeUndefined()
    expect(track('posterior', 2600)).toBe('posterior')
    expect(track('posterior', 4000)).toBeUndefined()
  })
})
