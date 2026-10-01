// Tilt indicator maths (docs/SPEC.md §6). DeviceOrientation Euler angles hit gimbal lock when
// the device is upright, so gamma isn't read directly: world-up in device coordinates is
//   up = (−cos β·sin γ, sin β, cos β·cos γ)
// then roll = atan2(up.x, up.y) (relative to the screen's orientation) and pitch = asin(up.z).

export const TILT_LIMITS = { rollDeg: 2, pitchDeg: 5 } as const

export interface Tilt {
  /** Rotation in the screen plane; 0 when the screen's vertical is truly vertical. */
  roll: number
  /** Lean toward or away from the subject; 0 when the screen is vertical. */
  pitch: number
}

const toRad = (deg: number) => (deg * Math.PI) / 180
const toDeg = (rad: number) => (rad * 180) / Math.PI

/** Wraps an angle into (−180°, 180°]. */
function wrap(deg: number): number {
  const wrapped = ((((deg + 180) % 360) + 360) % 360) - 180
  return wrapped === -180 ? 180 : wrapped
}

export function tiltFromOrientation(betaDeg: number, gammaDeg: number, screenAngleDeg = 0): Tilt {
  const beta = toRad(betaDeg)
  const gamma = toRad(gammaDeg)
  const up = {
    x: -Math.cos(beta) * Math.sin(gamma),
    y: Math.sin(beta),
    z: Math.cos(beta) * Math.cos(gamma),
  }
  return {
    roll: wrap(toDeg(Math.atan2(up.x, up.y)) - screenAngleDeg),
    pitch: toDeg(Math.asin(Math.max(-1, Math.min(1, up.z)))),
  }
}

/** Warn when roll exceeds 2° or pitch exceeds 5°. */
export const isTilted = ({ roll, pitch }: Tilt): boolean =>
  Math.abs(roll) > TILT_LIMITS.rollDeg || Math.abs(pitch) > TILT_LIMITS.pitchDeg
