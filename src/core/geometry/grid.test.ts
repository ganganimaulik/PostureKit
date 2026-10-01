import { describe, expect, it } from 'vitest'
import { gridSpacingPx, levelCross, levelGrid } from './grid'

const SIZE = { width: 1000, height: 2000 }

describe('gridSpacingPx', () => {
  it('is 10 cm when calibrated, otherwise 5 % of the image height', () => {
    expect(gridSpacingPx(SIZE, 12.5)).toBe(125)
    expect(gridSpacingPx(SIZE)).toBe(100)
    expect(gridSpacingPx(SIZE, 0)).toBe(100)
  })
})

describe('levelGrid', () => {
  it('crosses the whole image through its centre', () => {
    const { vertical, horizontal } = levelGrid(SIZE, 0, 100)
    const reach = Math.hypot(1000, 2000) / 2
    const count = Math.ceil(reach / 100)
    expect(vertical).toHaveLength(2 * count + 1)
    const centre = vertical[count]!
    expect(centre.from.x).toBeCloseTo(500, 9)
    expect(centre.from.y).toBeCloseTo(1000 + reach, 9)
    expect(centre.to.y).toBeCloseTo(1000 - reach, 9)
    expect(horizontal[count + 1]!.from.y).toBeCloseTo(900, 9)
  })

  it('tilts with the roll correction', () => {
    const { vertical } = levelGrid(SIZE, 2, 100)
    const centre = vertical[Math.floor(vertical.length / 2)]!
    // Like the vertical reference that set the roll (golden test 8), the corrected vertical
    // leans right going up the image.
    const angle =
      (Math.atan2(centre.to.x - centre.from.x, centre.from.y - centre.to.y) * 180) / Math.PI
    expect(angle).toBeCloseTo(2, 9)
  })

  it('has only the centre lines without a spacing', () => {
    const { vertical, horizontal } = levelGrid(SIZE, 0, 0)
    expect(vertical).toHaveLength(1)
    expect(horizontal).toHaveLength(1)
  })
})

describe('levelCross', () => {
  it('runs level through the point', () => {
    const { horizontal, vertical } = levelCross(SIZE, 0, { x: 300, y: 400 })
    expect(horizontal.from.y).toBeCloseTo(400, 9)
    expect(horizontal.to.y).toBeCloseTo(400, 9)
    expect(vertical.from.x).toBeCloseTo(300, 9)
    expect(vertical.to.x).toBeCloseTo(300, 9)
  })
})
