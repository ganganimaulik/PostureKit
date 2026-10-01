// Sitting measurements, exactly as docs/SPEC.md §8.4. All have sides R, L: R from sit_right,
// L from sit_left. Points are level-frame (x right, y up). Listed head to foot.

import { atan2Deg, interior } from '../../geometry/angles'
import { distance } from '../../geometry/vector'
import type { Direction, MeasurementDefinition } from '../types'
import { BILATERAL, defineMeasurement, sittingView, toCm } from './shared'

const SITTING = 'sitting' as const
const EYE_LEVEL: Direction = {
  positive: 'below eye level',
  negative: 'above eye level',
  zero: 'at eye level',
}

/** Shared fields for the sitting measurements; each supplies the rest. */
const base = {
  protocol: SITTING,
  sides: BILATERAL,
  needsCalibration: false,
  symmetric: false,
} as const

export const SITTING_MEASUREMENTS: readonly MeasurementDefinition[] = [
  // Head and neck
  defineMeasurement({
    ...base,
    id: 'sit_cva',
    label: 'Craniovertebral angle (CVA)',
    region: 'head',
    unit: 'deg',
    better: 'higher',
    observation: { kind: 'cva', subject: 'CVA' },
    definition:
      'Angle between the horizontal and the line from C7 to the tragus. Below 48–50° is defined as forward head posture.',
    source: (side) => ({ view: sittingView(side), landmarks: { c7: 'C7', tragus: 'TRAGUS' } }),
    overlay: { kind: 'fromHorizontal', from: 'c7', to: 'tragus' },
    compute: (p, ctx) => atan2Deg(p.tragus.y - p.c7.y, (p.tragus.x - p.c7.x) * ctx.anteriorSign),
  }),

  // Screen position
  defineMeasurement({
    ...base,
    id: 'viewing_angle',
    label: 'Viewing angle',
    region: 'screen',
    unit: 'deg',
    better: 'towardRange',
    direction: EYE_LEVEL,
    observation: { kind: 'value', subject: 'Viewing angle' },
    definition: 'Angle from horizontal eye level down to the centre of the screen.',
    source: (side) => ({ view: sittingView(side), landmarks: { eye: 'EYE', screen: 'SCR_MID' } }),
    overlay: { kind: 'fromHorizontal', from: 'eye', to: 'screen' },
    compute: (p) => atan2Deg(p.eye.y - p.screen.y, Math.abs(p.screen.x - p.eye.x)),
  }),
  defineMeasurement({
    ...base,
    id: 'screen_top_angle',
    label: 'Screen top angle',
    region: 'screen',
    unit: 'deg',
    better: 'towardRange',
    direction: EYE_LEVEL,
    observation: { kind: 'value', subject: 'Screen top angle' },
    definition: 'Angle from horizontal eye level down to the top of the screen; 0 is eye level.',
    source: (side) => ({ view: sittingView(side), landmarks: { eye: 'EYE', screen: 'SCR_TOP' } }),
    overlay: { kind: 'fromHorizontal', from: 'eye', to: 'screen' },
    compute: (p) => atan2Deg(p.eye.y - p.screen.y, Math.abs(p.screen.x - p.eye.x)),
  }),
  defineMeasurement({
    ...base,
    id: 'viewing_distance',
    label: 'Viewing distance',
    region: 'screen',
    unit: 'cm',
    needsCalibration: true,
    better: 'towardRange',
    observation: { kind: 'value', subject: 'Viewing distance' },
    definition: 'Distance from the eye to the centre of the screen (2D approximation).',
    source: (side) => ({ view: sittingView(side), landmarks: { eye: 'EYE', screen: 'SCR_MID' } }),
    overlay: { kind: 'distance', a: 'eye', b: 'screen' },
    compute: (p, ctx) => toCm(distance(p.eye, p.screen), ctx),
  }),

  // Arms
  defineMeasurement({
    ...base,
    id: 'elbow_angle',
    label: 'Elbow angle',
    region: 'arms',
    unit: 'deg',
    better: 'towardRange',
    observation: { kind: 'value', subject: 'Elbow angle' },
    definition: 'Angle at the elbow between the upper arm (acromion) and the forearm (wrist).',
    source: (side) => ({
      view: sittingView(side),
      landmarks: { acr: 'ACR', elb: 'ELB', wrs: 'WRS' },
    }),
    overlay: { kind: 'joint', a: 'acr', vertex: 'elb', c: 'wrs' },
    compute: (p) => interior(p.acr, p.elb, p.wrs),
  }),
  defineMeasurement({
    ...base,
    id: 'forearm_angle',
    label: 'Forearm angle',
    region: 'arms',
    unit: 'deg',
    better: 'lowerAbs',
    symmetric: true,
    direction: { positive: 'wrist above elbow', negative: 'wrist below elbow' },
    observation: { kind: 'value', subject: 'Forearm angle' },
    definition: 'Angle of the forearm (elbow to wrist) from horizontal.',
    source: (side) => ({ view: sittingView(side), landmarks: { elb: 'ELB', wrs: 'WRS' } }),
    overlay: { kind: 'fromHorizontal', from: 'elb', to: 'wrs' },
    compute: (p) => atan2Deg(p.wrs.y - p.elb.y, Math.abs(p.wrs.x - p.elb.x)),
  }),

  // Trunk
  defineMeasurement({
    ...base,
    id: 'trunk_incline',
    label: 'Trunk incline',
    region: 'trunk',
    unit: 'deg',
    better: 'towardRange',
    direction: { positive: 'reclined', negative: 'leaning forward' },
    observation: { kind: 'value', subject: 'Trunk incline' },
    definition: 'Lean from vertical of the trunk (greater trochanter to acromion).',
    source: (side) => ({ view: sittingView(side), landmarks: { gt: 'GT', acr: 'ACR' } }),
    overlay: { kind: 'fromVertical', from: 'gt', to: 'acr' },
    compute: (p, ctx) => atan2Deg((p.gt.x - p.acr.x) * ctx.anteriorSign, p.acr.y - p.gt.y),
  }),

  // Pelvis and hips
  defineMeasurement({
    ...base,
    id: 'trunk_thigh',
    label: 'Trunk–thigh angle',
    region: 'pelvis',
    unit: 'deg',
    better: 'towardRange',
    observation: { kind: 'value', subject: 'Trunk–thigh angle' },
    definition:
      'Angle at the hip between the trunk (acromion) and the thigh (lateral femoral epicondyle).',
    source: (side) => ({
      view: sittingView(side),
      landmarks: { acr: 'ACR', gt: 'GT', lfe: 'LFE' },
    }),
    overlay: { kind: 'joint', a: 'acr', vertex: 'gt', c: 'lfe' },
    compute: (p) => interior(p.acr, p.gt, p.lfe),
  }),
  defineMeasurement({
    ...base,
    id: 'thigh_angle',
    label: 'Thigh angle',
    region: 'pelvis',
    unit: 'deg',
    better: 'lowerAbs',
    symmetric: true,
    direction: { positive: 'knee lower than hip', negative: 'knee higher than hip' },
    observation: { kind: 'value', subject: 'Thigh angle' },
    definition: 'Angle of the thigh (greater trochanter to knee) from horizontal.',
    source: (side) => ({ view: sittingView(side), landmarks: { gt: 'GT', lfe: 'LFE' } }),
    overlay: { kind: 'fromHorizontal', from: 'gt', to: 'lfe' },
    compute: (p) => atan2Deg(p.gt.y - p.lfe.y, Math.abs(p.lfe.x - p.gt.x)),
  }),

  // Knees
  defineMeasurement({
    ...base,
    id: 'knee_angle',
    label: 'Knee angle',
    region: 'knees',
    unit: 'deg',
    better: 'towardRange',
    observation: { kind: 'value', subject: 'Knee angle' },
    definition:
      'Angle at the knee between the thigh (greater trochanter) and the lower leg (lateral malleolus).',
    source: (side) => ({
      view: sittingView(side),
      landmarks: { gt: 'GT', lfe: 'LFE', lm: 'LM' },
    }),
    overlay: { kind: 'joint', a: 'gt', vertex: 'lfe', c: 'lm' },
    compute: (p) => interior(p.gt, p.lfe, p.lm),
  }),
]
