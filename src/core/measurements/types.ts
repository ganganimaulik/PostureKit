import type { Point, Posture, Side, ViewId } from '../types'

export type Unit = 'deg' | 'cm'

/**
 * Comparison rule (docs/SPEC.md §8.5): `higher` means an increase is better; `lowerAbs` means a
 * smaller magnitude is better; `towardRange` means closer to the normal range is better.
 */
export type ImprovementRule = 'higher' | 'lowerAbs' | 'towardRange'

export type Status = 'normal' | 'borderline' | 'abnormal' | 'unrated'

/** Body regions, head to foot, for grouping and ordering. */
export type RegionId =
  'head' | 'screen' | 'shoulders' | 'arms' | 'trunk' | 'pelvis' | 'knees' | 'feet'

export interface Direction {
  /** Word for a positive value, e.g. "right side lower", "eversion". */
  positive: string
  negative: string
  /** Word for a value that rounds to 0, e.g. "level". */
  zero?: string
}

export type ObservationStyle =
  /** "Shoulders (front view): right side lower by 2.9°." */
  | { kind: 'level'; subject: string }
  /** "Trunk shift (front view): 2.5° to the left (reference ≤ 2°)." */
  | { kind: 'value'; subject: string | Readonly<Record<Side, string>> }
  /**
   * CVA: "Below CVA screening threshold (right side view): CVA 42.3° (reference ≥ 50°)." when below the
   * normal range, otherwise the plain value style with `subject`.
   */
  | { kind: 'cva'; subject: string }

export interface ComputeContext {
  side: Side | null
  anteriorSign: 1 | -1
  /** Set (and > 0) whenever the measurement needs calibration; the engine checks first. */
  pxPerCm?: number
  plumbOffsetPx: number
}

export interface MeasurementSource<R extends string> {
  view: ViewId
  /** Role → landmark id in that view. */
  landmarks: Readonly<Record<R, string>>
}

/** A point in a measurement drawing: a landmark role, or the midpoint of two roles. */
export type OverlayPoint<R extends string> = R | readonly [R, R]

/**
 * How the editor and reports draw a measurement (docs/SPEC.md §9, §10): the measured segments,
 * what they are measured against, and the angle. Points are the measurement's landmark roles;
 * `measurementShapes` (overlay.ts) works the shapes out in the level frame.
 */
export type MeasurementOverlay<R extends string> =
  /** The segment from → to, measured against the horizontal through `from`. */
  | { kind: 'fromHorizontal'; from: OverlayPoint<R>; to: OverlayPoint<R> }
  /** The segment from → to, measured against the vertical through `from`. */
  | { kind: 'fromVertical'; from: OverlayPoint<R>; to: OverlayPoint<R> }
  /** Two arms from a vertex and the angle between them (elbow, knee, hip). */
  | { kind: 'joint'; a: R; vertex: R; c: R }
  /** a → vertex → c, measured as the bend away from a straight line at the vertex. */
  | { kind: 'bend'; a: R; vertex: R; c: R }
  /** The angle between two lines; the first is redrawn through the start of the second. */
  | { kind: 'lines'; first: readonly [R, R]; second: readonly [R, R] }
  /** The horizontal offset of `point` from the plumb line through `base`. */
  | { kind: 'plumb'; point: OverlayPoint<R>; base: OverlayPoint<R> }
  /** The distance between two points. */
  | { kind: 'distance'; a: R; b: R }

export interface SecondaryValue {
  value: number
  unit: Unit
}

export interface MeasurementDefinition<R extends string = string> {
  /** Base id. Bilateral measurements produce `${id}_r` and `${id}_l`. */
  id: string
  protocol: Posture
  label: string
  region: RegionId
  /** ['R', 'L'] for bilateral measurements; unset for a single result. */
  sides?: readonly Side[]
  unit: Unit
  needsCalibration: boolean
  better: ImprovementRule
  /** Ranges compare abs(value) (docs/SPEC.md §8.5). */
  symmetric: boolean
  /** Signed values are shown as magnitude plus these words. */
  direction?: Direction
  observation: ObservationStyle
  /** One-line definition for the report appendix. */
  definition: string
  source(side: Side | null): MeasurementSource<R>
  /** How it is drawn on the photo. Roles are inferred from `source`, not from this. */
  overlay: MeasurementOverlay<NoInfer<R>>
  /** Level-frame points by role. Returns NaN or null when the geometry is degenerate. */
  compute(points: Readonly<Record<R, Point>>, ctx: ComputeContext): number | null
  /** Extra value shown alongside, e.g. shoulder height difference in cm when calibrated. */
  secondary?(points: Readonly<Record<R, Point>>, ctx: ComputeContext): SecondaryValue | null
}

/** Reference ranges key on the base measurement id; `other`/`unspecified` patients use `any`. */
export type RangeSex = 'any' | 'male' | 'female'

/**
 * A value is normal inside [normalMin, normalMax], borderline inside the enclosing
 * [borderlineMin, borderlineMax], otherwise abnormal. An unset normal bound is unbounded; an
 * unset borderline bound falls back to the normal bound on that side (no borderline band there).
 * Symmetric measurements compare abs(value).
 */
export interface RangeValues {
  normalMin?: number
  normalMax?: number
  borderlineMin?: number
  borderlineMax?: number
}

export interface ReferenceRange extends RangeValues {
  measurementId: string
  sex: RangeSex
  note?: string
}

export interface DefaultReferenceRange extends ReferenceRange {
  sourceNote: string
  sourceUrl: string
  /** false = PLACEHOLDER: show a placeholder badge in Settings. */
  validated: boolean
}

export type MissingReason =
  'missing-view' | 'excluded' | 'missing-landmarks' | 'needs-calibration' | 'degenerate'

export interface MeasurementResult {
  /** Result key: base id, or `${id}_r` / `${id}_l`. */
  key: string
  measurementId: string
  side: Side | null
  view: ViewId
  value: number | null
  secondary?: SecondaryValue
  /** Why value is null. */
  reason?: MissingReason
  /** Landmark ids that are needed but not placed. */
  missing: string[]
}
