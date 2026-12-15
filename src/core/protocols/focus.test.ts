import { describe, it, expect } from 'vitest'
import { finalizeBlockers } from './completion'
import { focusKeys, focusedProtocols, sameProtocol, selectedViews } from './focus'
import { measurementsFor, resultKeys } from '../measurements/registry'

describe('focused protocols', () => {
  const protocol = 'combined' as const
  it('exposes every measurement and side exactly once', () => {
    expect([...focusKeys].sort()).toEqual(measurementsFor(protocol).flatMap(resultKeys).sort())
    expect(focusedProtocols.map((focus) => selectedViews({ protocol, focus }).length)).toEqual([
      3, 2, 4, 2, 3,
    ])
  })
  it('requires just the selected landmarks including explicit manual points', () => {
    const focus = { name: 'Side screen', keys: ['screen_top_angle_r'] }
    const views = selectedViews({ protocol, focus })
    expect(views.map((v) => v.id)).toEqual(['sit_right'])
    expect(finalizeBlockers(protocol, [{ view: 'sit_right', landmarks: [] }], focus)).toMatchObject(
      [
        {
          view: 'sit_right',
          reason: 'missing-landmarks',
          landmarks: expect.arrayContaining(['SCR_TOP']),
        },
      ],
    )
    expect(
      finalizeBlockers(protocol, [{ view: 'sit_right', excluded: true, landmarks: [] }], focus),
    ).toEqual([])
  })
  it('requires a heel photo only when selected', () => {
    expect(finalizeBlockers(protocol, [], { name: 'Heel', keys: ['rearfoot_l'] })).toEqual([
      { view: 'posterior_feet', reason: 'not-captured' },
    ])
  })
  it('compares identical selections independent of order or name', () => {
    const a = { protocol, focus: { name: 'Check', keys: ['cva_l', 'cva_r'] } }
    expect(sameProtocol(a, { protocol, focus: { name: 'Other', keys: ['cva_r', 'cva_l'] } })).toBe(
      true,
    )
    expect(sameProtocol(a, { protocol })).toBe(false)
    expect(sameProtocol(a, { protocol, focus: { name: 'Check', keys: ['cva_l'] } })).toBe(false)
  })
})
