import { angleFromVertical, interior } from '../../geometry/angles'
import type { Side, ViewId } from '../../types'
import type { MeasurementDefinition } from '../types'
import { BILATERAL, bySide, defineMeasurement, sided } from './shared'

// Each reading describes one frame. Clinics can set ranges for their chosen squat depth.
const base = {
  protocol: 'squat',
  sides: BILATERAL,
  unit: 'deg',
  needsCalibration: false,
  better: 'towardRange',
  symmetric: false,
} as const
const sideView = (side: Side | null): ViewId => (side === 'L' ? 'squat_left' : 'squat_right')

export const SQUAT_MEASUREMENTS: readonly MeasurementDefinition[] = [
  defineMeasurement({
    ...base,
    id: 'squat_trunk',
    label: 'Trunk lean',
    region: 'trunk',
    observation: { kind: 'value', subject: 'Trunk lean' },
    definition: 'Angle from vertical of the line from hip to shoulder in the side view.',
    direction: { positive: 'forward', negative: 'backward' },
    source: (side) => ({ view: sideView(side), landmarks: { hip: 'GT', shoulder: 'HH' } }),
    overlay: { kind: 'fromVertical', from: 'hip', to: 'shoulder' },
    compute: ({ hip, shoulder }, ctx) => angleFromVertical(hip, shoulder) * ctx.anteriorSign,
  }),
  defineMeasurement({
    ...base,
    id: 'squat_hip',
    label: 'Hip angle',
    region: 'pelvis',
    observation: { kind: 'value', subject: 'Hip angle' },
    definition: 'Interior angle at the hip between the shoulder and knee in the side view.',
    source: (side) => ({
      view: sideView(side),
      landmarks: { shoulder: 'HH', hip: 'GT', knee: 'LFE' },
    }),
    overlay: { kind: 'joint', a: 'shoulder', vertex: 'hip', c: 'knee' },
    compute: (p) => interior(p.shoulder, p.hip, p.knee),
  }),
  defineMeasurement({
    ...base,
    id: 'squat_knee',
    label: 'Knee angle',
    region: 'knees',
    observation: { kind: 'value', subject: 'Knee angle' },
    definition:
      'Interior angle at the knee between the hip and ankle in the side view. A straight leg measures 180°.',
    source: (side) => ({
      view: sideView(side),
      landmarks: { hip: 'GT', knee: 'LFE', ankle: 'LM' },
    }),
    overlay: { kind: 'joint', a: 'hip', vertex: 'knee', c: 'ankle' },
    compute: (p) => interior(p.hip, p.knee, p.ankle),
  }),
  defineMeasurement({
    ...base,
    id: 'squat_shin_front',
    label: 'Shin tilt',
    region: 'knees',
    observation: { kind: 'value', subject: bySide('shin tilt') },
    definition:
      'Angle from vertical of the line from ankle to kneecap in the front view. Inward means the knee is closer to the midline than the ankle.',
    direction: { positive: 'inward', negative: 'outward' },
    source: (side) => ({
      view: 'squat_front',
      landmarks: { ankle: sided('ANK', side), knee: sided('PAT', side) },
    }),
    overlay: { kind: 'fromVertical', from: 'ankle', to: 'knee' },
    compute: ({ knee, ankle }, ctx) => angleFromVertical(ankle, knee) * (ctx.side === 'L' ? -1 : 1),
  }),
  defineMeasurement({
    ...base,
    id: 'squat_shin_side',
    label: 'Shin lean',
    region: 'knees',
    observation: { kind: 'value', subject: 'Shin lean' },
    definition: 'Angle from vertical of the line from ankle to knee in the side view.',
    direction: { positive: 'forward', negative: 'backward' },
    source: (side) => ({ view: sideView(side), landmarks: { ankle: 'LM', knee: 'LFE' } }),
    overlay: { kind: 'fromVertical', from: 'ankle', to: 'knee' },
    compute: ({ knee, ankle }, ctx) => angleFromVertical(ankle, knee) * ctx.anteriorSign,
  }),
]
