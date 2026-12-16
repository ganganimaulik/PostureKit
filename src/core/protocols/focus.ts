import { resultKey, viewMeasurements } from '../measurements/registry'
import type { Protocol } from '../types'
import { PROTOCOLS, viewsFor, type ViewDefinition } from './views'

/** A self-contained selection. Keys include side, so a single lateral photo is possible. */
export interface Focus {
  name: string
  keys: string[]
}

interface Selection {
  protocol: Protocol
  focus?: Focus
}

export const protocolLabel = ({ protocol, focus }: Selection) =>
  focus?.name ?? PROTOCOLS[protocol].label

export function sameProtocol(a: Selection, b: Selection) {
  const left = a.focus?.keys ?? []
  const right = b.focus?.keys ?? []
  return (
    a.protocol === b.protocol &&
    left.length === right.length &&
    left.every((key) => right.includes(key))
  )
}

export const choices = viewsFor('combined').map((view) => ({
  view,
  items: viewMeasurements(view.id).map(({ def, side }) => ({
    key: resultKey(def.id, side),
    id: def.id,
    label: def.label + (side && !view.nearSide ? (side === 'R' ? ' (right)' : ' (left)') : ''),
    calibration: def.needsCalibration,
    landmarks: Object.values(def.source(side).landmarks),
  })),
}))

export const focusKeys = choices.flatMap((group) => group.items.map((item) => item.key))

function preset(name: string, ...ids: string[]): Focus {
  return {
    name,
    keys: choices.flatMap((group) =>
      group.items.filter((item) => ids.includes(item.id)).map((item) => item.key),
    ),
  }
}

export const focusedProtocols = [
  preset('Neck and shoulders', 'head_tilt', 'shoulder_level_ant', 'cva', 'shoulder_angle'),
  preset(
    'Desk worker',
    'sit_cva',
    'viewing_angle',
    'screen_top_angle',
    'elbow_angle',
    'forearm_angle',
    'trunk_incline',
  ),
  preset(
    'Lower-limb alignment',
    'pelvic_level_ant',
    'q_angle',
    'knee_sagittal',
    'calcaneal_vertical',
  ),
  preset(
    'Standing symmetry',
    'head_tilt',
    'shoulder_level_ant',
    'shoulder_level_post',
    'trunk_shift_ant',
    'spinal_alignment',
    'pelvic_level_ant',
    'pelvic_level_post',
  ),
  preset('Squat mechanics', 'squat_shin_front', 'squat_trunk', 'squat_knee'),
]

/** Include selected views in guided capture, even the heel close-up. Only captured views require their selected landmarks. */
export function selectedViews({ protocol, focus }: Selection): ViewDefinition[] {
  if (!focus) return viewsFor(protocol)
  return choices.flatMap(({ view, items }) => {
    const ids = new Set(
      items.filter((item) => focus.keys.includes(item.key)).flatMap((item) => item.landmarks),
    )
    if (!ids.size) return []
    return [
      {
        ...view,
        optional: false,
        landmarks: view.landmarks
          .filter((l) => ids.has(l.id))
          .map((l) => ({ ...l, required: true })),
      },
    ]
  })
}
