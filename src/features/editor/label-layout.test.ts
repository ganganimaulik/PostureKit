import { describe, expect, it } from 'vitest'
import { layoutLabels } from './label-layout'

const UP = { x: 0, y: -1 }

describe('layoutLabels', () => {
  it('pushes a value label past one already there', () => {
    const { values } = layoutLabels(
      [
        { key: 'a', text: '2.9°', at: { x: 100, y: 100 }, direction: UP },
        { key: 'b', text: '4.1°', at: { x: 100, y: 100 }, direction: UP },
      ],
      [],
      1,
    )
    const a = values.get('a')!
    const b = values.get('b')!
    expect(b.y + b.height).toBeLessThanOrEqual(a.y)
    expect(b.x).toBeCloseTo(a.x, 9)
  })

  it('puts a landmark name to the right, then the left, else hides it', () => {
    const names = [
      { id: 'A', text: 'ACR_R', x: 100, y: 100, pinned: false },
      { id: 'B', text: 'ACR_L', x: 112, y: 100, pinned: false },
      { id: 'C', text: 'EAR_R', x: 106, y: 100, pinned: false },
    ]
    const layout = layoutLabels([], names, 1)
    expect(layout.names.get('A')!.x).toBeLessThan(100)
    expect(layout.names.get('B')!.x).toBeGreaterThan(112)
    expect(layout.names.has('C')).toBe(false)
  })

  it('always shows the pinned (selected) landmark’s name', () => {
    const names = [
      { id: 'A', text: 'ACR_R', x: 100, y: 100, pinned: false },
      { id: 'C', text: 'EAR_R', x: 106, y: 100, pinned: true },
    ]
    expect(layoutLabels([], names, 1).names.has('C')).toBe(true)
  })

  it('scales label sizes with the zoom', () => {
    const value = [{ key: 'a', text: '2.9°', at: { x: 0, y: 0 }, direction: UP }]
    const near = layoutLabels(value, [], 2).values.get('a')!
    const far = layoutLabels(value, [], 0.5).values.get('a')!
    expect(far.width).toBeCloseTo(near.width * 4, 9)
  })
})
