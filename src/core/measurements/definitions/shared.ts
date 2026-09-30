import type { Side, ViewId } from '../../types'
import type { ComputeContext, Direction, MeasurementDefinition } from '../types'

/** Identity helper that infers the landmark roles, so `compute` gets typed points. */
export function defineMeasurement<R extends string>(
  def: MeasurementDefinition<R>,
): MeasurementDefinition<R> {
  return def
}

export const BILATERAL = ['R', 'L'] as const satisfies readonly Side[]

/** Bilateral measurements are always computed per side; a null side is treated as right. */
const sideOf = (side: Side | null): Side => side ?? 'R'

/** Landmark id for a side in front, back and heel views: ASIS → ASIS_R. */
export const sided = (base: string, side: Side | null): string => `${base}_${sideOf(side)}`

/** R comes from the right side view, L from the left (docs/SPEC.md §3). */
export const lateralView = (side: Side | null): ViewId =>
  sideOf(side) === 'R' ? 'lateral_right' : 'lateral_left'

export const sittingView = (side: Side | null): ViewId =>
  sideOf(side) === 'R' ? 'sit_right' : 'sit_left'

/** "Right Q angle" / "Left Q angle". */
export const bySide = (label: string): Readonly<Record<Side, string>> => ({
  R: `Right ${label}`,
  L: `Left ${label}`,
})

/** px → cm. NaN (degenerate) if the view isn't calibrated; the engine checks first. */
export const toCm = (px: number, ctx: ComputeContext): number => px / (ctx.pxPerCm ?? Number.NaN)

export const LEVEL: Direction = {
  positive: 'right side lower',
  negative: 'left side lower',
  zero: 'level',
}

/** Front view: +x is image-right, which is the patient's left. */
export const FRONT_SIDEWAYS: Direction = { positive: 'to the left', negative: 'to the right' }

/** Back view: +x is image-right, which is the patient's right. */
export const BACK_SIDEWAYS: Direction = { positive: 'to the right', negative: 'to the left' }
