// Measurement drawings (docs/SPEC.md §9, §10): segments, references and angle arcs in image px,
// worked out in the level frame from each measurement's `overlay`. The editor draws them with
// Konva; the reports reuse them for the annotated images.

import { levelFrame, type LevelFrame } from '../geometry/frame'
import { add, length, midpoint, scale, sub } from '../geometry/vector'
import type { Point } from '../types'
import type { ViewInput } from './engine'
import { formatMagnitude } from './format'
import { measurementById } from './registry'
import type { MeasurementResult, OverlayPoint } from './types'

export interface OverlaySegment {
  from: Point
  to: Point
  /** `measure`: the measured line. `reference`: what it is measured against (drawn dashed). */
  kind: 'measure' | 'reference'
}

/**
 * The angle at `center`, in degrees clockwise from image-right (image y points down), which is
 * how canvas arcs are specified. The sweep is never negative.
 */
export interface OverlayArc {
  center: Point
  startDeg: number
  sweepDeg: number
}

export interface MeasurementShapes {
  key: string
  segments: OverlaySegment[]
  arc: OverlayArc | null
  /**
   * The value label. The renderer places it at `at`, pushed out along `direction` (a unit vector
   * in image coordinates) by a distance that suits its zoom.
   */
  label: { text: string; at: Point; direction: Point }
  /** Landmarks the measurement uses, for highlighting. */
  landmarkIds: string[]
}

const toDeg = (radians: number): number => (radians * 180) / Math.PI

const unit = (v: Point): Point | null => {
  const l = length(v)
  return l === 0 ? null : scale(v, 1 / l)
}

/** Image-space direction of the level-frame direction `d` at level-frame point `at`. */
function imageDirection(frame: LevelFrame, at: Point, d: Point): Point | null {
  return unit(sub(frame.fromLevel(add(at, d)), frame.fromLevel(at)))
}

/** The smaller angle between two level-frame directions at a level-frame vertex. */
function arcAt(frame: LevelFrame, vertex: Point, u: Point, w: Point): OverlayArc | null {
  const a = imageDirection(frame, vertex, u)
  const b = imageDirection(frame, vertex, w)
  if (!a || !b) return null
  const start = toDeg(Math.atan2(a.y, a.x))
  let sweep = (toDeg(Math.atan2(b.y, b.x)) - start) % 360
  if (sweep > 180) sweep -= 360
  if (sweep <= -180) sweep += 360
  return sweep >= 0
    ? { center: frame.fromLevel(vertex), startDeg: start, sweepDeg: sweep }
    : { center: frame.fromLevel(vertex), startDeg: start + sweep, sweepDeg: -sweep }
}

/** Unit vector pointing out from the middle of the arc (image coordinates). */
function bisector(arc: OverlayArc): Point {
  const mid = ((arc.startDeg + arc.sweepDeg / 2) * Math.PI) / 180
  return { x: Math.cos(mid), y: Math.sin(mid) }
}

const UP: Point = { x: 0, y: 1 }

/**
 * Shapes for one result, or null when it has no value (missing landmarks, no calibration).
 * `input` is the result's view.
 */
export function measurementShapes(
  result: MeasurementResult,
  input: ViewInput,
): MeasurementShapes | null {
  if (result.value === null) return null
  const def = measurementById(result.measurementId)
  const source = def.source(result.side)
  const frame = levelFrame(input, input.calibration.rollCorrectionDeg)
  const byId = new Map(input.landmarks.map((l) => [l.id, l]))

  const roles = new Map<string, Point>()
  for (const [role, id] of Object.entries(source.landmarks)) {
    const landmark = byId.get(id)
    if (!landmark) return null
    roles.set(role, frame.toLevel(landmark))
  }
  const role = (name: string): Point => {
    const p = roles.get(name)
    if (!p) throw new Error(`${def.id}: overlay role ${name} is not a landmark role`)
    return p
  }
  const at = (p: OverlayPoint<string>): Point =>
    typeof p === 'string' ? role(p) : midpoint(role(p[0]), role(p[1]))

  const level: OverlaySegment[] = []
  const segment = (from: Point, to: Point, kind: OverlaySegment['kind']) =>
    level.push({ from, to, kind })
  let arc: OverlayArc | null = null
  let label: { at: Point; direction: Point } | null = null

  const overlay = def.overlay
  switch (overlay.kind) {
    case 'fromHorizontal':
    case 'fromVertical': {
      const from = at(overlay.from)
      const d = sub(at(overlay.to), from)
      // The reference points the same way as the segment, along the level axis.
      const reference =
        overlay.kind === 'fromHorizontal'
          ? { x: Math.sign(d.x) || 1, y: 0 }
          : { x: 0, y: Math.sign(d.y) || 1 }
      segment(from, add(from, d), 'measure')
      segment(from, add(from, scale(reference, length(d))), 'reference')
      arc = arcAt(frame, from, reference, d)
      break
    }
    case 'joint': {
      const vertex = role(overlay.vertex)
      const a = role(overlay.a)
      const c = role(overlay.c)
      segment(vertex, a, 'measure')
      segment(vertex, c, 'measure')
      arc = arcAt(frame, vertex, sub(a, vertex), sub(c, vertex))
      break
    }
    case 'bend': {
      const a = role(overlay.a)
      const vertex = role(overlay.vertex)
      const c = role(overlay.c)
      segment(a, vertex, 'measure')
      segment(vertex, c, 'measure')
      // The straight continuation of a → vertex, the same length as the second arm.
      const straight = unit(sub(vertex, a))
      if (straight) {
        segment(vertex, add(vertex, scale(straight, length(sub(c, vertex)))), 'reference')
        arc = arcAt(frame, vertex, straight, sub(c, vertex))
      }
      break
    }
    case 'lines': {
      const [p, q] = [role(overlay.first[0]), role(overlay.first[1])]
      const [s, t] = [role(overlay.second[0]), role(overlay.second[1])]
      segment(p, q, 'measure')
      segment(s, t, 'measure')
      // The first line's direction, redrawn through the start of the second.
      const direction = unit(sub(q, p))
      if (direction) {
        segment(s, add(s, scale(direction, length(sub(t, s)))), 'reference')
        arc = arcAt(frame, s, direction, sub(t, s))
      }
      break
    }
    case 'plumb': {
      const point = at(overlay.point)
      const base = at(overlay.base)
      const x = base.x + (input.calibration.plumbOffsetPx ?? 0)
      const foot = { x, y: point.y }
      segment(point, foot, 'measure')
      segment({ x, y: base.y }, foot, 'reference')
      label = { at: midpoint(point, foot), direction: UP }
      break
    }
    case 'distance': {
      const a = role(overlay.a)
      const b = role(overlay.b)
      segment(a, b, 'measure')
      const d = unit(sub(b, a))
      label = { at: midpoint(a, b), direction: d ? { x: -d.y, y: d.x } : UP }
      break
    }
  }

  const text = formatMagnitude(def, result.value)
  const placed = arc
    ? { text, at: arc.center, direction: bisector(arc) }
    : label
      ? {
          text,
          at: frame.fromLevel(label.at),
          direction: imageDirection(frame, label.at, label.direction) ?? { x: 0, y: -1 },
        }
      : { text, at: frame.fromLevel(level[0]?.from ?? { x: 0, y: 0 }), direction: { x: 0, y: -1 } }

  return {
    key: result.key,
    segments: level.map((s) => ({
      from: frame.fromLevel(s.from),
      to: frame.fromLevel(s.to),
      kind: s.kind,
    })),
    arc,
    label: placed,
    landmarkIds: [...new Set(Object.values(source.landmarks))],
  }
}
