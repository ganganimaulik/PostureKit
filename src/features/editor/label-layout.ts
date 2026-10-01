// Keeps labels on the canvas readable when the photo is zoomed out: value labels are pushed out
// along their direction until they are clear, and landmark names that would collide are hidden
// (except the selected landmark's). Works in image px with sizes divided by the zoom, so the
// result matches what is on screen.

import type { Point } from '@/core'
import { labelWidth, SIZE } from './drawing'

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface ValueLabelInput {
  key: string
  text: string
  /** Where the label starts, before any push. */
  at: Point
  /** Unit vector to push it along. */
  direction: Point
}

export interface NameLabelInput {
  id: string
  text: string
  x: number
  y: number
  /** Always shown (the selected landmark). */
  pinned: boolean
}

export interface LabelLayout {
  values: Map<string, Box>
  names: Map<string, Box>
}

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

/** How far a value label may be pushed, in label heights. */
const MAX_PUSHES = 5

export function layoutLabels(
  values: readonly ValueLabelInput[],
  names: readonly NameLabelInput[],
  scale: number,
): LabelLayout {
  const placed: Box[] = []
  const free = (box: Box) => !placed.some((other) => overlaps(box, other))

  // Landmark markers are obstacles too.
  const marker = (SIZE.point + 2) / scale
  for (const name of names) {
    placed.push({ x: name.x - marker, y: name.y - marker, width: 2 * marker, height: 2 * marker })
  }

  const valueHeight = (SIZE.label + 6) / scale
  const valueBoxes = new Map<string, Box>()
  for (const value of values) {
    const width = (labelWidth(value.text, SIZE.label) + 6) / scale
    let box: Box = { x: 0, y: 0, width, height: valueHeight }
    for (let push = 0; push <= MAX_PUSHES; push++) {
      const along = push * (valueHeight + 2 / scale)
      box = {
        ...box,
        x: value.at.x + value.direction.x * along - width / 2,
        y: value.at.y + value.direction.y * along - valueHeight / 2,
      }
      if (free(box)) break
    }
    placed.push(box)
    valueBoxes.set(value.key, box)
  }

  const nameHeight = (SIZE.pointLabel + 2) / scale
  const gap = (SIZE.point + 4) / scale
  const nameBoxes = new Map<string, Box>()
  // The pinned label goes first so it never loses its place.
  for (const name of [...names].sort((a, b) => Number(b.pinned) - Number(a.pinned))) {
    const width = labelWidth(name.text, SIZE.pointLabel) / scale
    const y = name.y - nameHeight / 2
    const right = { x: name.x + gap, y, width, height: nameHeight }
    const left = { x: name.x - gap - width, y, width, height: nameHeight }
    const box = free(right) ? right : free(left) ? left : name.pinned ? right : null
    if (box) {
      placed.push(box)
      nameBoxes.set(name.id, box)
    }
  }
  return { values: valueBoxes, names: nameBoxes }
}
