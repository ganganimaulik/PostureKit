// Default reference ranges, exactly as docs/SPEC.md §8.2 and §8.4. Ranges key on the base
// measurement id. Measurements marked "clinic-defined" in the spec have no row here and stay
// unrated until the clinic sets one: rearfoot, shoulder_angle, pelvic_tilt and every plumb_*.
//
// Borderline bounds enclose the normal range (see RangeValues). PLACEHOLDER ranges (and ranges
// with a placeholder part) have validated: false and show a placeholder badge in Settings.

import type { DefaultReferenceRange } from './types'

export const SOURCES = {
  'P-CVA':
    '[P-CVA] Physiopedia, "Craniovertebral angle": CVA below 48–50° is defined as forward head posture.',
  'P-Q': '[P-Q] Physiopedia, "Q angle": males 12–15°, females 13–18°.',
  GR: '[GR] ScienceDirect Topics, "Genu recurvatum": more than 10° of knee hyperextension generally indicates pathology; a few degrees can be normal.',
  RCSP: '[RCSP] J Am Podiatr Med Assoc 1999;89(5):258: relaxed calcaneal stance position between 3° and 9° valgus in 95 % of healthy adults.',
  OSHA: '[OSHA] OSHA Computer Workstations eTool.',
} as const

const PLACEHOLDER = 'Placeholder: no validated default.'
const OSHA_DERIVED = `Placeholder derived from ${SOURCES.OSHA}`

/** normal abs(v) ≤ 2, borderline ≤ 4 (PLACEHOLDER): head tilt and every left/right level. */
const levelRange = (measurementId: string): DefaultReferenceRange => ({
  measurementId,
  sex: 'any',
  normalMax: 2,
  borderlineMax: 4,
  sourceNote: PLACEHOLDER,
  validated: false,
})

export const DEFAULT_RANGES: readonly DefaultReferenceRange[] = [
  // Standing
  levelRange('head_tilt'),
  levelRange('shoulder_level_ant'),
  levelRange('pelvic_level_ant'),
  {
    measurementId: 'trunk_shift_ant',
    sex: 'any',
    normalMax: 2,
    sourceNote: PLACEHOLDER,
    validated: false,
  },
  {
    measurementId: 'q_angle',
    sex: 'male',
    normalMin: 12,
    normalMax: 15,
    sourceNote: SOURCES['P-Q'],
    validated: true,
  },
  {
    measurementId: 'q_angle',
    sex: 'female',
    normalMin: 13,
    normalMax: 18,
    sourceNote: SOURCES['P-Q'],
    validated: true,
  },
  {
    measurementId: 'q_angle',
    sex: 'any',
    normalMin: 12,
    normalMax: 18,
    sourceNote: `Union of the male and female ranges, for other and unspecified sex. ${SOURCES['P-Q']}`,
    validated: true,
  },
  levelRange('shoulder_level_post'),
  levelRange('pelvic_level_post'),
  {
    measurementId: 'spinal_alignment',
    sex: 'any',
    normalMax: 2,
    sourceNote: PLACEHOLDER,
    validated: false,
  },
  {
    measurementId: 'calcaneal_vertical',
    sex: 'any',
    normalMin: 3,
    normalMax: 9,
    borderlineMin: 0,
    borderlineMax: 12,
    sourceNote: `Normal 3–9° eversion: ${SOURCES.RCSP} Borderline 0–12° is a placeholder.`,
    validated: false,
  },
  {
    measurementId: 'cva',
    sex: 'any',
    normalMin: 50,
    borderlineMin: 48,
    sourceNote: SOURCES['P-CVA'],
    validated: true,
  },
  {
    measurementId: 'knee_sagittal',
    sex: 'any',
    normalMin: -5,
    normalMax: 5,
    borderlineMin: -10,
    borderlineMax: 10,
    sourceNote: `Hyperextension side: ${SOURCES.GR} The flexion side is a placeholder.`,
    validated: false,
  },

  // Sitting
  {
    measurementId: 'sit_cva',
    sex: 'any',
    normalMin: 50,
    borderlineMin: 48,
    sourceNote: SOURCES['P-CVA'],
    validated: true,
  },
  {
    measurementId: 'trunk_thigh',
    sex: 'any',
    normalMin: 90,
    normalMax: 120,
    sourceNote: SOURCES.OSHA,
    validated: true,
  },
  {
    // normal 0–30, borderline -10 to 0 (the enclosing band is -10 to 30).
    measurementId: 'trunk_incline',
    sex: 'any',
    normalMin: 0,
    normalMax: 30,
    borderlineMin: -10,
    sourceNote: OSHA_DERIVED,
    validated: false,
  },
  {
    // normal -10 to 10; symmetric, so stored as abs(v) ≤ 10.
    measurementId: 'thigh_angle',
    sex: 'any',
    normalMax: 10,
    sourceNote: OSHA_DERIVED,
    validated: false,
  },
  {
    measurementId: 'knee_angle',
    sex: 'any',
    normalMin: 90,
    normalMax: 120,
    sourceNote: OSHA_DERIVED,
    validated: false,
  },
  {
    measurementId: 'elbow_angle',
    sex: 'any',
    normalMin: 90,
    normalMax: 120,
    sourceNote: SOURCES.OSHA,
    validated: true,
  },
  {
    // normal -10 to 10; symmetric, so stored as abs(v) ≤ 10.
    measurementId: 'forearm_angle',
    sex: 'any',
    normalMax: 10,
    sourceNote: OSHA_DERIVED,
    validated: false,
  },
  {
    measurementId: 'viewing_angle',
    sex: 'any',
    normalMin: 15,
    normalMax: 20,
    sourceNote: SOURCES.OSHA,
    validated: true,
  },
  {
    measurementId: 'screen_top_angle',
    sex: 'any',
    normalMin: 0,
    normalMax: 10,
    sourceNote: `Placeholder for "at or slightly below eye level". ${SOURCES.OSHA}`,
    validated: false,
  },
  {
    measurementId: 'viewing_distance',
    sex: 'any',
    normalMin: 50,
    normalMax: 100,
    sourceNote: SOURCES.OSHA,
    validated: true,
  },
]
