import type { Point } from '../types'

export const point = (x: number, y: number): Point => ({ x, y })

export const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y })

export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })

export const scale = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k })

export const dot = (a: Point, b: Point): number => a.x * b.x + a.y * b.y

/** z component of the 3D cross product; positive when b is counter-clockwise from a (y up). */
export const cross = (a: Point, b: Point): number => a.x * b.y - a.y * b.x

export const length = (a: Point): number => Math.hypot(a.x, a.y)

export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y)

export const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/** a + t·(b − a) */
export const lerp = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
})

/** Rotates counter-clockwise by `degrees` about the origin, in a y-up frame. */
export function rotateCCW(p: Point, degrees: number): Point {
  const t = (degrees * Math.PI) / 180
  const cos = Math.cos(t)
  const sin = Math.sin(t)
  return { x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos }
}
