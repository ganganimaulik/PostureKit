// Every tunable constant used to place initial landmarks, in one file (docs/SPEC.md §7, §8.1).
// Estimated landmarks and templates are rough starting points for the clinician to correct, not
// clinical values: tune them on real photos. Fractions are of the named distance.

export const ESTIMATOR = {
  /** Anterior ASIS: hip keypoint moved up by 10 % of the hip-to-shoulder distance. */
  asisUp: 0.1,
  /** Tibial tuberosity: PAT + 0.12 × (ankle keypoint − knee keypoint). */
  tibialTuberosityAlongShin: 0.12,
  /** Posterior C7: shoulder midpoint moved up by 15 % of shoulder width. */
  c7PosteriorUp: 0.15,
  /** PSIS: hip keypoint moved up by 10 % of the hip-to-shoulder distance… */
  psisUp: 0.1,
  /** …and 25 % of the way toward the hip midpoint. */
  psisTowardMidline: 0.25,
  /** Heel close-up: CALF sits 15 cm above ACH_MID when the view is calibrated… */
  calfAboveAchillesCm: 15,
  /** …otherwise up by 35 % of the knee-to-ankle distance. */
  calfUpKneeToAnkle: 0.35,
  /** ACH_INS: halfway from the heel keypoint up to the ankle keypoint's height. */
  achillesInsertionHeelToAnkle: 0.5,
  /** Side-view C7: posterior to the shoulder keypoint by 25 % of the shoulder-to-ear distance… */
  c7LateralPosterior: 0.25,
  /** …at 30 % of the way from shoulder height to ear height. */
  c7LateralHeight: 0.3,
} as const

/**
 * Minimum keypoint visibility used when deriving the facing direction from nose/ear or foot
 * keypoints. Matches the post-capture check's threshold (docs/SPEC.md §6).
 */
export const FACING_MIN_VISIBILITY = 0.5

/**
 * Default templates when no person is detected. Standing full-body views use figure units:
 * the figure spans 84 % of the image height starting 8 % from the top, centred horizontally.
 * [dx, dy]: dx × figure height from the centre line (front/back views: + is image-right; side
 * views: + is anterior), dy × figure height from the top of the head.
 */
export const FIGURE = { top: 0.08, height: 0.84 } as const

export const FIGURE_TEMPLATES = {
  anterior: {
    EAR_R: [-0.045, 0.075],
    EAR_L: [0.045, 0.075],
    ACR_R: [-0.115, 0.18],
    ACR_L: [0.115, 0.18],
    ASIS_R: [-0.07, 0.45],
    ASIS_L: [0.07, 0.45],
    PAT_R: [-0.055, 0.72],
    PAT_L: [0.055, 0.72],
    TT_R: [-0.055, 0.755],
    TT_L: [0.055, 0.755],
    ANK_R: [-0.05, 0.96],
    ANK_L: [0.05, 0.96],
  },
  posterior: {
    C7: [0, 0.14],
    ACR_R: [0.115, 0.18],
    ACR_L: [-0.115, 0.18],
    PSIS_R: [0.03, 0.47],
    PSIS_L: [-0.03, 0.47],
    HEEL_R: [0.05, 0.99],
    HEEL_L: [-0.05, 0.99],
  },
  lateral: {
    TRAGUS: [0, 0.075],
    C7: [-0.045, 0.13],
    HH: [0, 0.19],
    GT: [0, 0.48],
    LFE: [0.01, 0.72],
    LM: [-0.01, 0.96],
  },
} as const satisfies Record<string, Record<string, readonly [number, number]>>

/**
 * Heel close-up template (docs/SPEC.md §8.1), fractions of image width and height: left leg at
 * 35 % of the width, right leg at 65 %; CALF, ACH_MID, ACH_INS and HEEL at 20, 55, 65 and 85 %
 * of the height.
 */
export const FEET_TEMPLATE = {
  legX: { L: 0.35, R: 0.65 },
  y: { CALF: 0.2, ACH_MID: 0.55, ACH_INS: 0.65, HEEL: 0.85 },
} as const

/**
 * Sitting template, fractions of image width and height for a patient facing image-right
 * (mirrored for image-left). Covers the body only; the screen landmarks are manual.
 */
export const SITTING_TEMPLATE = {
  EYE: [0.44, 0.2],
  TRAGUS: [0.37, 0.21],
  C7: [0.31, 0.27],
  ACR: [0.33, 0.32],
  ELB: [0.35, 0.5],
  WRS: [0.5, 0.5],
  GT: [0.33, 0.62],
  LFE: [0.56, 0.62],
  LM: [0.56, 0.88],
} as const satisfies Record<string, readonly [number, number]>
