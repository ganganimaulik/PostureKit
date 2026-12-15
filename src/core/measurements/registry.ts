import type { Protocol, Side, ViewId } from '../types'
import { SQUAT_MEASUREMENTS } from './definitions/squat'
import { SITTING_MEASUREMENTS } from './definitions/sitting'
import { STANDING_MEASUREMENTS } from './definitions/standing'
import type { MeasurementDefinition, RegionId } from './types'

/** Every measurement, head to foot within each protocol. Registry order is display order. */
export const MEASUREMENTS: readonly MeasurementDefinition[] = [
  ...STANDING_MEASUREMENTS,
  ...SITTING_MEASUREMENTS,
  ...SQUAT_MEASUREMENTS,
]

/** Body regions head to foot, for grouping the review step and reports. */
export const REGIONS: readonly { id: RegionId; label: string }[] = [
  { id: 'head', label: 'Head and neck' },
  { id: 'screen', label: 'Screen position' },
  { id: 'shoulders', label: 'Shoulders' },
  { id: 'arms', label: 'Arms' },
  { id: 'trunk', label: 'Trunk and spine' },
  { id: 'pelvis', label: 'Pelvis and hips' },
  { id: 'knees', label: 'Knees' },
  { id: 'feet', label: 'Ankles and feet' },
]

const COMBINED_MEASUREMENTS = REGIONS.flatMap((region) =>
  MEASUREMENTS.filter((m) => m.region === region.id),
)
const BY_ID = new Map(MEASUREMENTS.map((m) => [m.id, m]))
const ORDER = new Map(MEASUREMENTS.map((m, index) => [m.id, index]))

export const getMeasurement = (id: string): MeasurementDefinition | undefined => BY_ID.get(id)

/** For ids that must exist (results produced by the engine). Throws on unknown ids. */
export function measurementById(id: string): MeasurementDefinition {
  const def = BY_ID.get(id)
  if (!def) throw new Error(`Unknown measurement: ${id}`)
  return def
}

export const measurementsFor = (protocol: Protocol): MeasurementDefinition[] =>
  protocol === 'combined'
    ? [...COMBINED_MEASUREMENTS]
    : MEASUREMENTS.filter((m) => m.protocol === protocol)

/** Head-to-foot position; unknown ids sort last. */
export const measurementOrder = (id: string): number => ORDER.get(id) ?? Number.MAX_SAFE_INTEGER

/** `${id}_r` / `${id}_l` for bilateral measurements, the base id otherwise. */
export const resultKey = (id: string, side: Side | null): string =>
  side ? `${id}_${side.toLowerCase()}` : id

export const resultKeys = (def: MeasurementDefinition): string[] =>
  (def.sides ?? [null]).map((side) => resultKey(def.id, side))

/** The measurements (and sides) that one view's landmarks produce, head to foot. */
export function viewMeasurements(
  view: ViewId,
): { def: MeasurementDefinition; side: Side | null }[] {
  return MEASUREMENTS.flatMap((def) =>
    (def.sides ?? [null])
      .filter((side) => def.source(side).view === view)
      .map((side) => ({ def, side })),
  )
}
