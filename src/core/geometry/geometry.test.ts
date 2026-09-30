import { describe, expect, it } from 'vitest'
import {
  add,
  angleFromVertical,
  atan2Deg,
  cross,
  distance,
  dot,
  interior,
  length,
  lerp,
  levelDiff,
  levelFrame,
  midpoint,
  point,
  pxPerCmFromHeight,
  pxPerCmFromTwoPoints,
  rollFromVerticalReference,
  rotateCCW,
  scale,
  signedAngle,
  sub,
  toDegrees,
} from '.'

const expectPoint = (actual: { x: number; y: number }, x: number, y: number) => {
  expect(actual.x).toBeCloseTo(x, 9)
  expect(actual.y).toBeCloseTo(y, 9)
}

describe('vector', () => {
  it('does basic arithmetic', () => {
    expect(add(point(1, 2), point(3, 4))).toEqual(point(4, 6))
    expect(sub(point(1, 2), point(3, 4))).toEqual(point(-2, -2))
    expect(scale(point(1, -2), 3)).toEqual(point(3, -6))
    expect(dot(point(1, 2), point(3, 4))).toBe(11)
    expect(cross(point(1, 0), point(0, 1))).toBe(1)
    expect(length(point(3, 4))).toBe(5)
    expect(distance(point(1, 1), point(4, 5))).toBe(5)
    expect(midpoint(point(0, 0), point(4, -2))).toEqual(point(2, -1))
    expect(lerp(point(0, 0), point(10, 20), 0.25)).toEqual(point(2.5, 5))
  })

  it('rotates counter-clockwise in a y-up frame', () => {
    expectPoint(rotateCCW(point(1, 0), 90), 0, 1)
    expectPoint(rotateCCW(point(0, 1), 90), -1, 0)
    expectPoint(rotateCCW(point(2, 3), -360), 2, 3)
  })
})

describe('angles', () => {
  it('converts radians to degrees', () => {
    expect(toDegrees(Math.PI)).toBe(180)
  })

  it('signedAngle is positive counter-clockwise from u to w', () => {
    expect(signedAngle(point(1, 0), point(0, 1))).toBeCloseTo(90, 9)
    expect(signedAngle(point(0, 1), point(1, 0))).toBeCloseTo(-90, 9)
    expect(signedAngle(point(1, 0), point(-1, 0))).toBeCloseTo(180, 9)
    expect(signedAngle(point(0, 0), point(1, 0))).toBeNaN()
  })

  it('interior is the unsigned angle at the vertex', () => {
    expect(interior(point(1, 0), point(0, 0), point(0, 1))).toBeCloseTo(90, 9)
    expect(interior(point(0, 1), point(0, 0), point(1, 0))).toBeCloseTo(90, 9)
    expect(interior(point(-1, 0), point(0, 0), point(1, 0))).toBeCloseTo(180, 9)
    expect(interior(point(0, 0), point(0, 0), point(1, 0))).toBeNaN()
  })

  it('levelDiff is positive when the left point is higher', () => {
    expect(levelDiff(point(-1, 0), point(1, 1))).toBeCloseTo(26.565, 3)
    // Independent of which side of the image each point is on.
    expect(levelDiff(point(1, 0), point(-1, 1))).toBeCloseTo(26.565, 3)
    expect(levelDiff(point(1, 1), point(-1, 0))).toBeCloseTo(-26.565, 3)
    expect(levelDiff(point(2, 2), point(2, 2))).toBeNaN()
  })

  it('angleFromVertical is atan2(dx, dy), positive leaning right', () => {
    expect(angleFromVertical(point(0, 0), point(1, 1))).toBeCloseTo(45, 9)
    expect(angleFromVertical(point(0, 0), point(-1, 1))).toBeCloseTo(-45, 9)
    expect(angleFromVertical(point(3, 3), point(3, 3))).toBeNaN()
  })

  it('atan2Deg is NaN only for (0, 0)', () => {
    expect(atan2Deg(1, 1)).toBeCloseTo(45, 9)
    expect(atan2Deg(0, -1)).toBeCloseTo(180, 9)
    expect(atan2Deg(0, 0)).toBeNaN()
  })
})

describe('level frame', () => {
  const size = { width: 1000, height: 2000 }

  it('puts the origin at the image centre with y up', () => {
    const frame = levelFrame(size)
    expectPoint(frame.toLevel(point(500, 1000)), 0, 0)
    expectPoint(frame.toLevel(point(600, 900)), 100, 100)
  })

  it('rotates counter-clockwise by the roll correction and round-trips', () => {
    const frame = levelFrame(size, 90)
    expectPoint(frame.toLevel(point(600, 1000)), 0, 100)
    for (const p of [point(0, 0), point(123.4, 1777), point(999, 5)]) {
      const back = frame.fromLevel(frame.toLevel(p))
      expectPoint(back, p.x, p.y)
    }
  })

  it('vertical reference: flips B−A to point up and returns atan2(v.x, v.y)', () => {
    const up = rollFromVerticalReference(point(500, 1800), point(535, 800))
    const down = rollFromVerticalReference(point(535, 800), point(500, 1800))
    expect(down).toBeCloseTo(up, 9)
    expect(rollFromVerticalReference(point(10, 900), point(10, 100))).toBe(0)
    expect(rollFromVerticalReference(point(10, 10), point(10, 10))).toBeNaN()
  })
})

describe('calibration', () => {
  it('scale from two points a known distance apart', () => {
    expect(pxPerCmFromTwoPoints(point(0, 0), point(300, 400), 50)).toBe(10)
    expect(pxPerCmFromTwoPoints(point(0, 0), point(0, 0), 50)).toBeNaN()
    expect(pxPerCmFromTwoPoints(point(0, 0), point(10, 0), 0)).toBeNaN()
    expect(pxPerCmFromTwoPoints(point(0, 0), point(10, 0), -5)).toBeNaN()
  })

  it('scale from patient height uses the level-frame vertical separation', () => {
    const size = { width: 1000, height: 2000 }
    // Floor clicked 200 px to the side: only the vertical 1700 px counts.
    expect(pxPerCmFromHeight(point(500, 100), point(700, 1800), 170, levelFrame(size))).toBe(10)
    // A 90° roll turns image-horizontal into level-vertical.
    const rolled = levelFrame(size, 90)
    expect(pxPerCmFromHeight(point(100, 1000), point(900, 1000), 80, rolled)).toBeCloseTo(10, 9)
    expect(pxPerCmFromHeight(point(500, 100), point(500, 100), 170, levelFrame(size))).toBeNaN()
    expect(pxPerCmFromHeight(point(500, 100), point(500, 900), 0, levelFrame(size))).toBeNaN()
  })
})
