// View and landmark registries (docs/SPEC.md §8.1 and §8.3). Protocols are data: the editor,
// capture and reports read these definitions instead of hard-coding views or landmarks.

import { POSTURES, type Posture, type Protocol, type Side, type ViewId } from '../types'
import type { PairedKeypoint } from './keypoints'

export type EstimatorId =
  | 'asis'
  | 'tibialTuberosity'
  | 'c7Posterior'
  | 'psis'
  | 'calf'
  | 'achillesMid'
  | 'achillesInsertion'
  | 'heelBase'
  | 'c7Lateral'

export type LandmarkInit =
  | { kind: 'ai'; keypoint: PairedKeypoint }
  | { kind: 'estimated'; estimator: EstimatorId }
  | { kind: 'manual' }

export interface LandmarkDefinition {
  id: string
  label: string
  /**
   * Front, back and heel views: the patient's side the landmark belongs to. Unset for side
   * views and midline landmarks; side views use the near side.
   */
  side?: Side
  required: boolean
  init: LandmarkInit
  /** One-line palpation hint for guided placement. */
  hint: string
}

export type ViewKind = 'front' | 'back' | 'side' | 'feet'

export interface ViewDefinition {
  id: ViewId
  protocol: Posture
  kind: ViewKind
  /** Title for tabs and capture cards. */
  label: string
  /** Used inside sentences, e.g. "Shoulders (front view): …". */
  phrase: string
  /** One-line positioning instruction for the capture card. */
  instruction: string
  optional: boolean
  /** Side views: the patient's side that faces the camera. */
  nearSide?: Side
  /** Side views: 1 if the patient faces image-right (docs/SPEC.md §7 view defaults). */
  defaultAnteriorSign?: 1 | -1
  /** Landmarks whose midpoint anchors the plumb line (docs/SPEC.md §8.2); unset if none. */
  plumb?: readonly string[]
  /** The scale tool can use the patient's height (standing full-body views, SPEC §8.0). */
  heightScale: boolean
  /** Head to foot; the editor's Tab order and guided placement follow it. */
  landmarks: readonly LandmarkDefinition[]
}

const SIDE_WORD = { R: 'Right', L: 'Left' } as const

const ai = (keypoint: PairedKeypoint): LandmarkInit => ({ kind: 'ai', keypoint })
const est = (estimator: EstimatorId): LandmarkInit => ({ kind: 'estimated', estimator })
const MANUAL: LandmarkInit = { kind: 'manual' }

/** A right/left pair of required landmarks: `${base}_R` then `${base}_L`. */
function pair(base: string, label: string, init: LandmarkInit, hint: string): LandmarkDefinition[] {
  return (['R', 'L'] as const).map((side) => ({
    id: `${base}_${side}`,
    label: `${SIDE_WORD[side]} ${label}`,
    side,
    required: true,
    init,
    hint,
  }))
}

const HINT = {
  ear: 'Lowest point of the ear lobe.',
  acromion: 'Bony tip at the top of the shoulder, at the outer end of the collarbone.',
  asis: 'Bony point at the front of the pelvis; follow the top of the hip bone forward.',
  patella: 'Centre of the kneecap.',
  tibialTuberosity: 'Bony bump on the front of the shin just below the kneecap.',
  ankle: 'Midway between the inner and outer ankle bones.',
  c7: 'Most prominent bump at the base of the neck; it stays put when the head tips back.',
  psis: 'Bony point under the dimple on each side of the lower back.',
  heelBack: 'Back of the heel, on its midline.',
  calf: 'Midline of the calf, about 15 cm above the Achilles midpoint.',
  achillesMid: 'Centre of the Achilles tendon at the height of the ankle bones.',
  achillesInsertion: 'Where the Achilles tendon meets the heel bone.',
  heelBase: 'Midline of the heel where it meets the floor.',
  tragus: 'Small flap of cartilage just in front of the ear canal.',
  humeralHead: 'Centre of the rounded top of the upper arm, just below the acromion.',
  greaterTrochanter: 'Bony point on the side of the hip; it rolls when the leg turns in and out.',
  lateralEpicondyleFemur: 'Bony point on the outside of the knee, at the end of the thigh bone.',
  lateralMalleolus: 'Outer ankle bone.',
  asisSide: 'Front bony point of the pelvis (ASIS), seen from the side.',
  psisSide: 'Back bony point of the pelvis (PSIS), seen from the side.',
  eyeOuter: 'Outer corner of the eye.',
  elbow: 'Bony point on the outside of the elbow.',
  wrist: 'Bony bump on the little-finger side of the wrist.',
  screenTop: "Top edge of the screen's display area.",
  screenMid: "Centre of the screen's display area.",
} as const

const ANTERIOR_LANDMARKS: LandmarkDefinition[] = [
  ...pair('EAR', 'ear lobule', ai('ear'), HINT.ear),
  // MediaPipe shoulders sit near the joint centre; the clinician moves them onto the acromion.
  ...pair('ACR', 'acromion', ai('shoulder'), HINT.acromion),
  ...pair('ASIS', 'ASIS', est('asis'), HINT.asis),
  ...pair('PAT', 'patella centre', ai('knee'), HINT.patella),
  ...pair('TT', 'tibial tuberosity', est('tibialTuberosity'), HINT.tibialTuberosity),
  ...pair('ANK', 'ankle midpoint', ai('ankle'), HINT.ankle),
]

const POSTERIOR_LANDMARKS: LandmarkDefinition[] = [
  {
    id: 'C7',
    label: 'C7 spinous process',
    required: true,
    init: est('c7Posterior'),
    hint: HINT.c7,
  },
  ...pair('ACR', 'acromion', ai('shoulder'), HINT.acromion),
  ...pair('PSIS', 'PSIS', est('psis'), HINT.psis),
  ...pair('HEEL', 'heel (back)', ai('heel'), HINT.heelBack),
]

/** One leg at a time, top to bottom, so guided placement follows the tendon. */
const FEET_LANDMARKS: LandmarkDefinition[] = (['R', 'L'] as const).flatMap((side) =>
  (
    [
      ['CALF', 'calf midline', est('calf'), HINT.calf],
      ['ACH_MID', 'Achilles midpoint', est('achillesMid'), HINT.achillesMid],
      ['ACH_INS', 'Achilles insertion', est('achillesInsertion'), HINT.achillesInsertion],
      ['HEEL', 'heel (base)', est('heelBase'), HINT.heelBase],
    ] as const
  ).map(([base, label, init, hint]) => ({
    id: `${base}_${side}`,
    label: `${SIDE_WORD[side]} ${label}`,
    side,
    required: true,
    init,
    hint,
  })),
)

const LATERAL_LANDMARKS: LandmarkDefinition[] = [
  { id: 'TRAGUS', label: 'Tragus', required: true, init: ai('ear'), hint: HINT.tragus },
  { id: 'C7', label: 'C7 spinous process', required: true, init: est('c7Lateral'), hint: HINT.c7 },
  {
    id: 'HH',
    label: 'Humeral head (midpoint)',
    required: true,
    init: ai('shoulder'),
    hint: HINT.humeralHead,
  },
  {
    id: 'GT',
    label: 'Greater trochanter',
    required: true,
    init: ai('hip'),
    hint: HINT.greaterTrochanter,
  },
  {
    id: 'LFE',
    label: 'Lateral femoral epicondyle',
    required: true,
    init: ai('knee'),
    hint: HINT.lateralEpicondyleFemur,
  },
  {
    id: 'LM',
    label: 'Lateral malleolus',
    required: true,
    init: ai('ankle'),
    hint: HINT.lateralMalleolus,
  },
  // Optional, for pelvic tilt. Manual only.
  { id: 'ASIS_S', label: 'ASIS', required: false, init: MANUAL, hint: HINT.asisSide },
  { id: 'PSIS_S', label: 'PSIS', required: false, init: MANUAL, hint: HINT.psisSide },
]

const SITTING_LANDMARKS: LandmarkDefinition[] = [
  {
    id: 'EYE',
    label: 'Eye (outer corner)',
    required: true,
    init: ai('eyeOuter'),
    hint: HINT.eyeOuter,
  },
  { id: 'TRAGUS', label: 'Tragus', required: true, init: ai('ear'), hint: HINT.tragus },
  { id: 'C7', label: 'C7 spinous process', required: true, init: est('c7Lateral'), hint: HINT.c7 },
  { id: 'ACR', label: 'Acromion', required: true, init: ai('shoulder'), hint: HINT.acromion },
  {
    id: 'ELB',
    label: 'Lateral epicondyle (elbow)',
    required: true,
    init: ai('elbow'),
    hint: HINT.elbow,
  },
  {
    id: 'WRS',
    label: 'Ulnar styloid (wrist)',
    required: true,
    init: ai('wrist'),
    hint: HINT.wrist,
  },
  {
    id: 'GT',
    label: 'Greater trochanter',
    required: true,
    init: ai('hip'),
    hint: HINT.greaterTrochanter,
  },
  {
    id: 'LFE',
    label: 'Lateral femoral epicondyle',
    required: true,
    init: ai('knee'),
    hint: HINT.lateralEpicondyleFemur,
  },
  {
    id: 'LM',
    label: 'Lateral malleolus',
    required: true,
    init: ai('ankle'),
    hint: HINT.lateralMalleolus,
  },
  // Optional workstation landmarks. Manual only.
  { id: 'SCR_TOP', label: 'Screen top edge', required: false, init: MANUAL, hint: HINT.screenTop },
  { id: 'SCR_MID', label: 'Screen centre', required: false, init: MANUAL, hint: HINT.screenMid },
]

const SQUAT_SIDE = LATERAL_LANDMARKS.filter(({ id }) => ['HH', 'GT', 'LFE', 'LM'].includes(id))

export const VIEWS: Readonly<Record<ViewId, ViewDefinition>> = {
  anterior: {
    id: 'anterior',
    plumb: ['ANK_R', 'ANK_L'],
    heightScale: true,
    protocol: 'standing',
    kind: 'front',
    label: 'Front',
    phrase: 'front view',
    instruction: 'Patient faces the camera, feet hip-width apart, arms relaxed at the sides.',
    optional: false,
    landmarks: ANTERIOR_LANDMARKS,
  },
  posterior: {
    id: 'posterior',
    plumb: ['HEEL_R', 'HEEL_L'],
    heightScale: true,
    protocol: 'standing',
    kind: 'back',
    label: 'Back',
    phrase: 'back view',
    instruction:
      'Patient faces away from the camera, feet hip-width apart, arms relaxed at the sides.',
    optional: false,
    landmarks: POSTERIOR_LANDMARKS,
  },
  lateral_right: {
    id: 'lateral_right',
    plumb: ['LM'],
    heightScale: true,
    protocol: 'standing',
    kind: 'side',
    label: 'Right side',
    phrase: 'right side view',
    instruction: "Patient's right side faces the camera, looking straight ahead, arms relaxed.",
    optional: false,
    nearSide: 'R',
    defaultAnteriorSign: 1,
    landmarks: LATERAL_LANDMARKS,
  },
  lateral_left: {
    id: 'lateral_left',
    plumb: ['LM'],
    heightScale: true,
    protocol: 'standing',
    kind: 'side',
    label: 'Left side',
    phrase: 'left side view',
    instruction: "Patient's left side faces the camera, looking straight ahead, arms relaxed.",
    optional: false,
    nearSide: 'L',
    defaultAnteriorSign: -1,
    landmarks: LATERAL_LANDMARKS,
  },
  posterior_feet: {
    id: 'posterior_feet',
    heightScale: false,
    protocol: 'standing',
    kind: 'feet',
    label: 'Heels (close-up)',
    phrase: 'heel close-up',
    instruction: 'From behind, close up: both lower legs and heels fill the frame.',
    optional: true,
    landmarks: FEET_LANDMARKS,
  },
  squat_front: {
    id: 'squat_front',
    protocol: 'squat',
    kind: 'front',
    label: 'Front',
    phrase: 'front view',
    instruction: 'Face the camera. Capture the squat with both knees and ankles visible.',
    optional: false,
    heightScale: false,
    plumb: ['ANK_R', 'ANK_L'],
    landmarks: [
      ...pair('PAT', 'patella centre', ai('knee'), HINT.patella),
      ...pair('ANK', 'ankle midpoint', ai('ankle'), HINT.ankle),
    ],
  },
  squat_right: {
    id: 'squat_right',
    protocol: 'squat',
    kind: 'side',
    label: 'Right side',
    phrase: 'right side view',
    instruction:
      'Right side toward the camera. Capture the same squat depth with the hip and knee visible.',
    optional: false,
    nearSide: 'R',
    defaultAnteriorSign: 1,
    heightScale: false,
    plumb: ['LM'],
    landmarks: SQUAT_SIDE,
  },
  squat_left: {
    id: 'squat_left',
    protocol: 'squat',
    kind: 'side',
    label: 'Left side',
    phrase: 'left side view',
    instruction:
      'Left side toward the camera. Capture the same squat depth with the hip and knee visible.',
    optional: false,
    nearSide: 'L',
    defaultAnteriorSign: -1,
    heightScale: false,
    plumb: ['LM'],
    landmarks: SQUAT_SIDE,
  },
  sit_right: {
    id: 'sit_right',
    heightScale: false,
    protocol: 'sitting',
    kind: 'side',
    label: 'Right side',
    phrase: 'right side view',
    instruction: "Patient's right side faces the camera, sitting as they usually work.",
    optional: false,
    nearSide: 'R',
    defaultAnteriorSign: 1,
    landmarks: SITTING_LANDMARKS,
  },
  sit_left: {
    id: 'sit_left',
    heightScale: false,
    protocol: 'sitting',
    kind: 'side',
    label: 'Left side',
    phrase: 'left side view',
    instruction: "Patient's left side faces the camera, sitting as they usually work.",
    optional: false,
    nearSide: 'L',
    defaultAnteriorSign: -1,
    landmarks: SITTING_LANDMARKS,
  },
}

export interface ProtocolDefinition {
  id: Protocol
  label: string
  /** Capture order. */
  views: readonly ViewId[]
}

const INDIVIDUAL: Readonly<Record<Posture, ProtocolDefinition>> = {
  standing: {
    id: 'standing',
    label: 'Standing',
    views: ['anterior', 'posterior', 'lateral_right', 'lateral_left', 'posterior_feet'],
  },
  squat: { id: 'squat', label: 'Squat', views: ['squat_front', 'squat_right', 'squat_left'] },
  sitting: { id: 'sitting', label: 'Sitting', views: ['sit_right', 'sit_left'] },
}

export const PROTOCOLS: Readonly<Record<Protocol, ProtocolDefinition>> = {
  ...INDIVIDUAL,
  combined: {
    id: 'combined',
    label: 'Combined',
    // Assign unnamed photos to all nine required views before the optional close-up.
    views: POSTURES.flatMap((p) => INDIVIDUAL[p].views).sort(
      (a, b) => Number(VIEWS[a].optional) - Number(VIEWS[b].optional),
    ),
  },
}

export function getView(id: ViewId, protocol?: Protocol): ViewDefinition {
  const view = VIEWS[id]
  if (protocol !== 'combined') return view
  return {
    ...view,
    label: `${PROTOCOLS[view.protocol].label} · ${view.label}`,
    phrase: `${view.protocol} ${view.phrase}`,
  }
}

export const viewsFor = (protocol: Protocol): ViewDefinition[] =>
  PROTOCOLS[protocol].views.map((id) => getView(id, protocol))

export function getLandmarkDefinition(view: ViewId, id: string): LandmarkDefinition | undefined {
  return VIEWS[view].landmarks.find((l) => l.id === id)
}

/** The anterior sign to use when a side view's calibration doesn't set one. */
export const defaultAnteriorSign = (view: ViewId): 1 | -1 => VIEWS[view].defaultAnteriorSign ?? 1
