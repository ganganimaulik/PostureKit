import type { Protocol, ViewKind } from '@/core'

/** Camera setup guidance shown on the capture step (docs/SPEC.md §6). */
export const SETUP_GUIDANCE: Readonly<Record<Protocol, readonly string[]>> = {
  standing: [
    'Camera about 1.35 m high and 2.5 m from the patient, level, with the lens square to the patient.',
    'Use portrait framing (turn the tablet, phone or camera): it roughly doubles the detail on the body.',
    'Plain background or a posture grid, fitted clothing. Markers are optional.',
  ],
  squat: [
    'Keep the camera level and the whole body in frame.',
    'Capture each view at the same point in the squat. Keep the arms clear of the hips and knees.',
  ],
  sitting: ['Camera side-on at desk height.', 'Fit the whole body and the screen in the frame.'],
}

export const HEEL_GUIDANCE =
  'Heel close-up: camera at ankle height about 1 m behind the patient, both lower legs and heels filling the frame.'

/** Portrait suits full-body standing views; the sitting scene and heel close-up are flexible. */
export const prefersPortrait = (kind: ViewKind, protocol: Protocol): boolean =>
  protocol === 'standing' && kind !== 'feet'
