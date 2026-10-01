// Standing measurements, exactly as docs/SPEC.md §8.2. Points are level-frame (x right, y up).
// Listed head to foot: the registry order is the review and observation order.

import {
  angleFromVertical,
  atan2Deg,
  interior,
  levelDiff,
  signedAngle,
} from '../../geometry/angles'
import { midpoint, sub } from '../../geometry/vector'
import type { Point, ViewId } from '../../types'
import type { ComputeContext, MeasurementDefinition, RegionId } from '../types'
import {
  BACK_SIDEWAYS,
  BILATERAL,
  bySide,
  defineMeasurement,
  FRONT_SIDEWAYS,
  lateralView,
  LEVEL,
  sided,
  toCm,
} from './shared'

const STANDING = 'standing' as const
const DOWN: Point = { x: 0, y: -1 }

/** levelDiff between a right/left landmark pair, as ° + lower side. */
function levelMeasurement(opts: {
  id: string
  view: ViewId
  base: string
  label: string
  subject: string
  region: RegionId
  definition: string
  withHeightCm?: boolean
}): MeasurementDefinition<'r' | 'l'> {
  return defineMeasurement({
    id: opts.id,
    protocol: STANDING,
    label: opts.label,
    region: opts.region,
    unit: 'deg',
    needsCalibration: false,
    better: 'lowerAbs',
    symmetric: true,
    direction: LEVEL,
    observation: { kind: 'level', subject: opts.subject },
    definition: opts.definition,
    source: () => ({
      view: opts.view,
      landmarks: { r: `${opts.base}_R`, l: `${opts.base}_L` },
    }),
    overlay: { kind: 'fromHorizontal', from: 'r', to: 'l' },
    compute: (p) => levelDiff(p.r, p.l),
    // "also height difference in cm if calibrated"; positive = left higher, like the angle.
    secondary: opts.withHeightCm
      ? (p, ctx) => (ctx.pxPerCm ? { value: toCm(p.l.y - p.r.y, ctx), unit: 'cm' } : null)
      : undefined,
  })
}

/** Front and back plumb lines: horizontal offset from the vertical through the mid-ankles/heels. */
function frontBackPlumb(opts: {
  id: string
  view: 'anterior' | 'posterior'
  label: string
  region: RegionId
  /** One landmark, or a pair whose midpoint is used. */
  body: readonly [string] | readonly [string, string]
  definition: string
}): MeasurementDefinition<'a' | 'b' | 'footR' | 'footL'> {
  const foot = opts.view === 'anterior' ? 'ANK' : 'HEEL'
  const [a, b = a] = opts.body
  return defineMeasurement({
    id: opts.id,
    protocol: STANDING,
    label: opts.label,
    region: opts.region,
    unit: 'cm',
    needsCalibration: true,
    better: 'lowerAbs',
    symmetric: true,
    direction: opts.view === 'anterior' ? FRONT_SIDEWAYS : BACK_SIDEWAYS,
    observation: { kind: 'value', subject: opts.label },
    definition: opts.definition,
    source: () => ({
      view: opts.view,
      landmarks: { a, b, footR: `${foot}_R`, footL: `${foot}_L` },
    }),
    overlay: { kind: 'plumb', point: ['a', 'b'], base: ['footR', 'footL'] },
    compute: (p, ctx) => {
      const plumbX = midpoint(p.footR, p.footL).x + ctx.plumbOffsetPx
      return toCm(midpoint(p.a, p.b).x - plumbX, ctx)
    },
  })
}

/** Side-view plumb line through LM.x + plumbOffsetPx; positive = anterior. */
function sagittalPlumb(opts: {
  id: string
  landmark: string
  label: string
  region: RegionId
  definition: string
}): MeasurementDefinition<'point' | 'lm'> {
  return defineMeasurement({
    id: opts.id,
    protocol: STANDING,
    label: opts.label,
    region: opts.region,
    sides: BILATERAL,
    unit: 'cm',
    needsCalibration: true,
    better: 'lowerAbs',
    symmetric: true,
    direction: { positive: 'anterior', negative: 'posterior' },
    observation: { kind: 'value', subject: opts.label },
    definition: opts.definition,
    source: (side) => ({ view: lateralView(side), landmarks: { point: opts.landmark, lm: 'LM' } }),
    overlay: { kind: 'plumb', point: 'point', base: 'lm' },
    compute: (p, ctx: ComputeContext) => {
      const plumbX = p.lm.x + ctx.plumbOffsetPx
      return toCm((p.point.x - plumbX) * ctx.anteriorSign, ctx)
    },
  })
}

/** θ for the heel close-up: R = θ, L = −θ, so positive is eversion (valgus) on both sides. */
const heelAngle = (theta: number, ctx: ComputeContext): number =>
  ctx.side === 'L' ? -theta : theta

export const STANDING_MEASUREMENTS: readonly MeasurementDefinition[] = [
  // Head and neck
  levelMeasurement({
    id: 'head_tilt',
    view: 'anterior',
    base: 'EAR',
    label: 'Head tilt',
    subject: 'Head',
    region: 'head',
    definition: 'Tilt from horizontal of the line joining the ear lobules (front view).',
  }),
  defineMeasurement({
    id: 'cva',
    protocol: STANDING,
    label: 'Craniovertebral angle (CVA)',
    region: 'head',
    sides: BILATERAL,
    unit: 'deg',
    needsCalibration: false,
    better: 'higher',
    symmetric: false,
    observation: { kind: 'cva', subject: 'CVA' },
    definition:
      'Angle between the horizontal and the line from C7 to the tragus. Below 48–50° is defined as forward head posture.',
    source: (side) => ({ view: lateralView(side), landmarks: { c7: 'C7', tragus: 'TRAGUS' } }),
    overlay: { kind: 'fromHorizontal', from: 'c7', to: 'tragus' },
    compute: (p, ctx) => atan2Deg(p.tragus.y - p.c7.y, (p.tragus.x - p.c7.x) * ctx.anteriorSign),
  }),
  sagittalPlumb({
    id: 'plumb_sag_tragus',
    landmark: 'TRAGUS',
    label: 'Tragus plumb-line offset',
    region: 'head',
    definition:
      'Horizontal distance of the tragus from a vertical line through the lateral malleolus.',
  }),
  frontBackPlumb({
    id: 'plumb_ant_head',
    view: 'anterior',
    label: 'Head plumb-line offset',
    region: 'head',
    body: ['EAR_R', 'EAR_L'],
    definition:
      'Horizontal distance of the ear-lobule midpoint from a vertical line through the ankle midpoint (front view).',
  }),
  frontBackPlumb({
    id: 'plumb_post_c7',
    view: 'posterior',
    label: 'C7 plumb-line offset',
    region: 'head',
    body: ['C7'],
    definition:
      'Horizontal distance of C7 from a vertical line through the heel midpoint (back view).',
  }),

  // Shoulders
  levelMeasurement({
    id: 'shoulder_level_ant',
    view: 'anterior',
    base: 'ACR',
    label: 'Shoulder level',
    subject: 'Shoulders',
    region: 'shoulders',
    definition: 'Tilt from horizontal of the line joining the acromions (front view).',
    withHeightCm: true,
  }),
  levelMeasurement({
    id: 'shoulder_level_post',
    view: 'posterior',
    base: 'ACR',
    label: 'Shoulder level',
    subject: 'Shoulders',
    region: 'shoulders',
    definition: 'Tilt from horizontal of the line joining the acromions (back view).',
  }),
  defineMeasurement({
    id: 'shoulder_angle',
    protocol: STANDING,
    label: 'Shoulder angle',
    region: 'shoulders',
    sides: BILATERAL,
    unit: 'deg',
    needsCalibration: false,
    better: 'higher',
    symmetric: false,
    observation: { kind: 'value', subject: 'Shoulder angle' },
    definition:
      'Angle between the horizontal and the line from C7 to the humeral head; smaller values mean more protracted shoulders.',
    source: (side) => ({ view: lateralView(side), landmarks: { c7: 'C7', hh: 'HH' } }),
    overlay: { kind: 'fromHorizontal', from: 'c7', to: 'hh' },
    compute: (p, ctx) => atan2Deg(p.c7.y - p.hh.y, (p.hh.x - p.c7.x) * ctx.anteriorSign),
  }),
  sagittalPlumb({
    id: 'plumb_sag_hh',
    landmark: 'HH',
    label: 'Humeral head plumb-line offset',
    region: 'shoulders',
    definition:
      'Horizontal distance of the humeral head from a vertical line through the lateral malleolus.',
  }),
  frontBackPlumb({
    id: 'plumb_ant_shoulders',
    view: 'anterior',
    label: 'Shoulder plumb-line offset',
    region: 'shoulders',
    body: ['ACR_R', 'ACR_L'],
    definition:
      'Horizontal distance of the acromion midpoint from a vertical line through the ankle midpoint (front view).',
  }),
  frontBackPlumb({
    id: 'plumb_post_shoulders',
    view: 'posterior',
    label: 'Shoulder plumb-line offset',
    region: 'shoulders',
    body: ['ACR_R', 'ACR_L'],
    definition:
      'Horizontal distance of the acromion midpoint from a vertical line through the heel midpoint (back view).',
  }),

  // Trunk and spine
  defineMeasurement({
    id: 'trunk_shift_ant',
    protocol: STANDING,
    label: 'Trunk shift',
    region: 'trunk',
    unit: 'deg',
    needsCalibration: false,
    better: 'lowerAbs',
    symmetric: true,
    direction: FRONT_SIDEWAYS,
    observation: { kind: 'value', subject: 'Trunk shift' },
    definition:
      'Lean from vertical of the line from the ASIS midpoint to the acromion midpoint (front view).',
    source: () => ({
      view: 'anterior',
      landmarks: { asisR: 'ASIS_R', asisL: 'ASIS_L', acrR: 'ACR_R', acrL: 'ACR_L' },
    }),
    overlay: { kind: 'fromVertical', from: ['asisR', 'asisL'], to: ['acrR', 'acrL'] },
    compute: (p) => angleFromVertical(midpoint(p.asisR, p.asisL), midpoint(p.acrR, p.acrL)),
  }),
  defineMeasurement({
    id: 'spinal_alignment',
    protocol: STANDING,
    label: 'Spinal alignment',
    region: 'trunk',
    unit: 'deg',
    needsCalibration: false,
    better: 'lowerAbs',
    symmetric: true,
    direction: BACK_SIDEWAYS,
    observation: { kind: 'value', subject: 'Spinal alignment' },
    definition: 'Lean from vertical of the line from the PSIS midpoint to C7 (back view).',
    source: () => ({
      view: 'posterior',
      landmarks: { c7: 'C7', psisR: 'PSIS_R', psisL: 'PSIS_L' },
    }),
    overlay: { kind: 'fromVertical', from: ['psisR', 'psisL'], to: 'c7' },
    compute: (p) => angleFromVertical(midpoint(p.psisR, p.psisL), p.c7),
  }),

  // Pelvis and hips
  levelMeasurement({
    id: 'pelvic_level_ant',
    view: 'anterior',
    base: 'ASIS',
    label: 'Pelvic level',
    subject: 'Pelvis',
    region: 'pelvis',
    definition: 'Tilt from horizontal of the line joining the ASIS (front view).',
  }),
  levelMeasurement({
    id: 'pelvic_level_post',
    view: 'posterior',
    base: 'PSIS',
    label: 'Pelvic level',
    subject: 'Pelvis',
    region: 'pelvis',
    definition: 'Tilt from horizontal of the line joining the PSIS (back view).',
  }),
  defineMeasurement({
    id: 'pelvic_tilt',
    protocol: STANDING,
    label: 'Pelvic tilt',
    region: 'pelvis',
    sides: BILATERAL,
    unit: 'deg',
    needsCalibration: false,
    better: 'towardRange',
    symmetric: false,
    direction: { positive: 'anterior tilt', negative: 'posterior tilt' },
    observation: { kind: 'value', subject: 'Pelvic tilt' },
    definition: 'Angle from horizontal of the line from ASIS to PSIS (side view).',
    source: (side) => ({ view: lateralView(side), landmarks: { asis: 'ASIS_S', psis: 'PSIS_S' } }),
    overlay: { kind: 'fromHorizontal', from: 'asis', to: 'psis' },
    compute: (p) => atan2Deg(p.psis.y - p.asis.y, Math.abs(p.asis.x - p.psis.x)),
  }),
  sagittalPlumb({
    id: 'plumb_sag_gt',
    landmark: 'GT',
    label: 'Greater trochanter plumb-line offset',
    region: 'pelvis',
    definition:
      'Horizontal distance of the greater trochanter from a vertical line through the lateral malleolus.',
  }),
  frontBackPlumb({
    id: 'plumb_ant_pelvis',
    view: 'anterior',
    label: 'Pelvis plumb-line offset',
    region: 'pelvis',
    body: ['ASIS_R', 'ASIS_L'],
    definition:
      'Horizontal distance of the ASIS midpoint from a vertical line through the ankle midpoint (front view).',
  }),
  frontBackPlumb({
    id: 'plumb_post_pelvis',
    view: 'posterior',
    label: 'Pelvis plumb-line offset',
    region: 'pelvis',
    body: ['PSIS_R', 'PSIS_L'],
    definition:
      'Horizontal distance of the PSIS midpoint from a vertical line through the heel midpoint (back view).',
  }),

  // Knees
  defineMeasurement({
    id: 'q_angle',
    protocol: STANDING,
    label: 'Q angle',
    region: 'knees',
    sides: BILATERAL,
    unit: 'deg',
    needsCalibration: false,
    better: 'towardRange',
    symmetric: false,
    observation: { kind: 'value', subject: bySide('Q angle') },
    definition:
      'Angle between the line from ASIS to the patella centre and the line from the patella centre to the tibial tuberosity.',
    source: (side) => ({
      view: 'anterior',
      landmarks: { asis: sided('ASIS', side), pat: sided('PAT', side), tt: sided('TT', side) },
    }),
    overlay: { kind: 'bend', a: 'asis', vertex: 'pat', c: 'tt' },
    compute: (p) => Math.abs(signedAngle(sub(p.pat, p.asis), sub(p.tt, p.pat))),
  }),
  defineMeasurement({
    id: 'knee_sagittal',
    protocol: STANDING,
    label: 'Knee sagittal angle',
    region: 'knees',
    sides: BILATERAL,
    unit: 'deg',
    needsCalibration: false,
    better: 'towardRange',
    symmetric: false,
    direction: { positive: 'hyperextension', negative: 'flexion' },
    observation: { kind: 'value', subject: 'Knee sagittal angle' },
    definition:
      'Deviation of the knee from the straight line between the greater trochanter and the lateral malleolus.',
    source: (side) => ({ view: lateralView(side), landmarks: { gt: 'GT', lfe: 'LFE', lm: 'LM' } }),
    overlay: { kind: 'bend', a: 'gt', vertex: 'lfe', c: 'lm' },
    compute: (p, ctx) => {
      const magnitude = 180 - interior(p.gt, p.lfe, p.lm)
      const legHeight = p.lm.y - p.gt.y
      if (legHeight === 0) return Number.NaN
      // Where the GT–LM line is at the LFE's height; posterior of it means hyperextension.
      const lineX = p.gt.x + ((p.lfe.y - p.gt.y) / legHeight) * (p.lm.x - p.gt.x)
      return (p.lfe.x - lineX) * ctx.anteriorSign < 0 ? magnitude : -magnitude
    },
  }),
  sagittalPlumb({
    id: 'plumb_sag_lfe',
    landmark: 'LFE',
    label: 'Knee plumb-line offset',
    region: 'knees',
    definition:
      'Horizontal distance of the lateral femoral epicondyle from a vertical line through the lateral malleolus.',
  }),

  // Ankles and feet
  defineMeasurement({
    id: 'calcaneal_vertical',
    protocol: STANDING,
    label: 'Calcaneal angle',
    region: 'feet',
    sides: BILATERAL,
    unit: 'deg',
    needsCalibration: false,
    better: 'towardRange',
    symmetric: false,
    direction: { positive: 'eversion', negative: 'inversion' },
    observation: { kind: 'value', subject: bySide('calcaneal angle') },
    definition:
      'Angle of the heel (Achilles insertion to heel base) from vertical; positive is eversion (valgus).',
    source: (side) => ({
      view: 'posterior_feet',
      landmarks: { ins: sided('ACH_INS', side), heel: sided('HEEL', side) },
    }),
    overlay: { kind: 'fromVertical', from: 'ins', to: 'heel' },
    compute: (p, ctx) => heelAngle(signedAngle(DOWN, sub(p.heel, p.ins)), ctx),
  }),
  defineMeasurement({
    id: 'rearfoot',
    protocol: STANDING,
    label: 'Rearfoot angle',
    region: 'feet',
    sides: BILATERAL,
    unit: 'deg',
    needsCalibration: false,
    better: 'towardRange',
    symmetric: false,
    direction: { positive: 'eversion', negative: 'inversion' },
    observation: { kind: 'value', subject: bySide('rearfoot angle') },
    definition:
      'Angle between the lower leg (calf to Achilles midpoint) and the heel (Achilles insertion to heel base); positive is eversion (valgus).',
    source: (side) => ({
      view: 'posterior_feet',
      landmarks: {
        calf: sided('CALF', side),
        mid: sided('ACH_MID', side),
        ins: sided('ACH_INS', side),
        heel: sided('HEEL', side),
      },
    }),
    overlay: { kind: 'lines', first: ['calf', 'mid'], second: ['ins', 'heel'] },
    compute: (p, ctx) => heelAngle(signedAngle(sub(p.mid, p.calf), sub(p.heel, p.ins)), ctx),
  }),
]
