// Evidence review and protocol limitations: docs/REFERENCE_RANGES.md.
// Only explicit screening criteria or ergonomic targets are rated. Descriptive
// statistics and qualitative advice stay visible in Settings without a cutoff.
import type { DefaultReferenceRange } from './types'

const positions = 'https://www.osha.gov/etools/computer-workstations/positions'
const monitors = 'https://www.osha.gov/etools/computer-workstations/components/monitors'
const sitting = 'https://www.ccohs.ca/oshanswers/ergonomics/sitting/sitting_position.pdf'
const pubmed = (id: number) => `https://pubmed.ncbi.nlm.nih.gov/${id}/`

function target(
  measurementId: string,
  normalMin: number,
  normalMax: number | undefined,
  sourceNote: string,
  sourceUrl: string,
): DefaultReferenceRange {
  return {
    measurementId,
    sex: 'any',
    normalMin,
    ...(normalMax !== undefined && { normalMax }),
    sourceNote,
    sourceUrl,
    validated: true,
  }
}

export const DEFAULT_RANGES: readonly DefaultReferenceRange[] = [
  target(
    'cva',
    50,
    undefined,
    'Two Methods of Forward Head Posture Assessment (2024). Standing C7–tragus screen below 50°. Cutoffs vary across studies.',
    'https://pmc.ncbi.nlm.nih.gov/articles/PMC11012400/',
  ),
  target(
    'sit_cva',
    50,
    undefined,
    'J Clin Med 2023, 12, 1780. Seated C7–tragus screen below 50°. The comparison group was above 55°. Sitting can reduce CVA.',
    'https://www.mdpi.com/2077-0383/12/5/1780',
  ),
  target(
    'trunk_thigh',
    90,
    120,
    'CCOHS, Good Body Position, p. 1. Seated hip angle.',
    sitting + '#page=1',
  ),
  target(
    'knee_angle',
    90,
    130,
    'CCOHS, Good Body Position, p. 1. Interior knee angle while sitting.',
    sitting + '#page=1',
  ),
  target(
    'trunk_incline',
    0,
    30,
    'CCOHS, Good Body Position, p. 2. Upright to reclined, measured from vertical.',
    sitting + '#page=2',
  ),
  target(
    'elbow_angle',
    90,
    120,
    'OSHA, Good Working Positions. Elbow bend at a computer workstation.',
    positions,
  ),
  target(
    'viewing_angle',
    15,
    20,
    'OSHA, Monitors, Fig. 6. Screen centre below horizontal eye level. Reclining can change the angle.',
    monitors,
  ),
  target(
    'viewing_distance',
    50,
    100,
    'OSHA, Monitors, Fig. 1. Preferred eye-to-screen distance. The calibrated photo estimates this in 2D.',
    monitors,
  ),
]

const alignment = {
  note: 'SAPO review (PMID 28069258) describes healthy adult women. It does not establish a general asymmetry cutoff for this measurement.',
  url: pubmed(28069258),
}
const sagittal = {
  note: 'Sagittal photogrammetry review (PMID 24793372) reports group averages. These do not define individual limits.',
  url: pubmed(24793372),
}
const plumb = {
  note: 'Plumb measurements depend on the reference line. The app allows the clinician to move it. See PMID 21374854 for C7 and gravity lines.',
  url: pubmed(21374854),
}
const squat = {
  note: 'Squat mechanics vary with depth, stance and technique. Define the task and frame before setting a range (PMID 38576836).',
  url: pubmed(38576836),
}
const parallel = {
  note: 'OSHA recommends roughly horizontal alignment without specifying a degree tolerance.',
  url: positions,
}

export const CLINIC_RANGE_EVIDENCE: Readonly<
  Record<string, { note: string; url: string } | undefined>
> = {
  head_tilt: alignment,
  shoulder_level_ant: alignment,
  shoulder_level_post: alignment,
  pelvic_level_ant: alignment,
  pelvic_level_post: alignment,
  trunk_shift_ant: alignment,
  spinal_alignment: alignment,
  q_angle: {
    note: 'Standing Q-angle averages in college students (PMID 1558251) do not establish sex-specific limits for individual photos.',
    url: pubmed(1558251),
  },
  shoulder_angle: {
    note: 'Published rounded shoulder measurements can use the acromion. This angle uses the humeral head.',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC13626990/',
  },
  knee_sagittal: {
    note: 'The knee photogrammetry study (PMID 40278515) evaluated agreement between methods. It does not establish symmetric flexion and hyperextension limits.',
    url: pubmed(40278515),
  },
  pelvic_tilt: sagittal,
  calcaneal_vertical: {
    note: 'The stance study (PMID 10349290) uses calcaneal bisection. This photo uses the Achilles insertion and heel.',
    url: pubmed(10349290),
  },
  rearfoot: {
    note: 'Clinical foot posture measurements vary between assessors. No matching cutoff identified for these four landmarks.',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3431260/',
  },
  plumb_sag_tragus: plumb,
  plumb_sag_hh: plumb,
  plumb_sag_gt: plumb,
  plumb_sag_lfe: plumb,
  plumb_ant_head: plumb,
  plumb_ant_shoulders: plumb,
  plumb_ant_pelvis: plumb,
  plumb_post_c7: plumb,
  plumb_post_shoulders: plumb,
  plumb_post_pelvis: plumb,
  thigh_angle: parallel,
  forearm_angle: parallel,
  screen_top_angle: {
    note: 'OSHA recommends the screen top at or just below eye level without specifying a maximum angle.',
    url: monitors,
  },
  squat_trunk: squat,
  squat_hip: squat,
  squat_knee: squat,
  squat_shin_front: squat,
  squat_shin_side: squat,
}
