// Which MediaPipe delegate runs pose detection, measured on each device (docs/DECISIONS.md, M4).
// The GPU compiles its shaders during its first detection, which can take seconds; the CPU
// starts quickly but may be slower per photo. Detection times are kept per device, and the
// delegate with the shorter expected wait for the photos still to come is used.

import { PROTOCOLS } from '@/core'

export type Delegate = 'CPU' | 'GPU'

export const DELEGATES: readonly Delegate[] = ['CPU', 'GPU']

export interface DelegateTimes {
  /** ms for the first detection after the delegate starts (the GPU compiles shaders then). */
  first: number | null
  /** ms for the detections after that. */
  later: number | null
  /** It failed to start or to detect on this device. */
  failed: boolean
}

export interface DelegateProfile {
  /** Model, runtime and browser the times belong to; when it changes, measuring starts over. */
  env: string
  times: Record<Delegate, DelegateTimes>
}

export interface DelegateState {
  /** The delegate whose landmarker is running, if any. */
  running: Delegate | null
  /** The running delegate has finished a detection, so it is warmed up. */
  warm: boolean
  /** Detections that found a person so far in this session (page load), on any delegate. */
  done: number
}

/** Photos in the largest protocol: a session's expected wait is worked out for this many. */
export const PHOTOS_PER_SESSION = Math.max(
  ...Object.values(PROTOCOLS).map((protocol) => protocol.views.length),
)

/** Weight of a new time in the running average. */
const SMOOTHING = 0.3

const UNMEASURED: DelegateTimes = { first: null, later: null, failed: false }

export const emptyProfile = (env: string): DelegateProfile => ({
  env,
  times: { CPU: { ...UNMEASURED }, GPU: { ...UNMEASURED } },
})

const measured = (
  times: DelegateTimes,
): times is DelegateTimes & { first: number; later: number } =>
  times.first !== null && times.later !== null

/**
 * The delegate for the next detection. The running delegate keeps going until it has both
 * times. CPU is measured first because it starts quickly; GPU is tried from the session's
 * second photo on, so the first photo is never the slow one. Once both are measured, the shorter
 * expected wait for the rest of the session wins: a warm delegate costs `later` per photo, a
 * cold one `first` and then `later`.
 */
export function chooseDelegate(profile: DelegateProfile, state: DelegateState): Delegate {
  const usable = DELEGATES.filter((delegate) => !profile.times[delegate].failed)
  if (usable.length < 2) return usable[0] ?? 'CPU'
  if (state.running && !measured(profile.times[state.running])) return state.running
  if (!measured(profile.times.CPU)) return 'CPU'
  if (!measured(profile.times.GPU)) return state.done === 0 ? 'CPU' : 'GPU'

  const photos = Math.max(1, PHOTOS_PER_SESSION - state.done)
  const wait = (delegate: Delegate): number => {
    const times = profile.times[delegate]
    if (!measured(times)) return Number.POSITIVE_INFINITY
    const warm = state.running === delegate && state.warm
    return warm ? photos * times.later : times.first + (photos - 1) * times.later
  }
  return wait('GPU') < wait('CPU') ? 'GPU' : 'CPU'
}

const average = (previous: number | null, ms: number): number =>
  previous === null ? ms : previous + (ms - previous) * SMOOTHING

/** Records a detection that found a person; `first` if the delegate wasn't warm yet. */
export function recordDetection(
  profile: DelegateProfile,
  delegate: Delegate,
  ms: number,
  first: boolean,
): DelegateProfile {
  const times = profile.times[delegate]
  const next = first
    ? { ...times, first: average(times.first, ms) }
    : { ...times, later: average(times.later, ms) }
  return { ...profile, times: { ...profile.times, [delegate]: next } }
}

export function recordFailure(profile: DelegateProfile, delegate: Delegate): DelegateProfile {
  return {
    ...profile,
    times: { ...profile.times, [delegate]: { ...profile.times[delegate], failed: true } },
  }
}

// Kept in localStorage: the times describe this device, so they must not travel in backups.
const STORAGE_KEY = 'posturekit.pose-delegates'

export type ProfileStorage = Pick<Storage, 'getItem' | 'setItem'>

/** localStorage, or null where it is unavailable (some private modes throw on access). */
export function browserStorage(): ProfileStorage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

const isTime = (value: unknown): value is number | null =>
  value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0)

function isTimes(value: unknown): value is DelegateTimes {
  if (typeof value !== 'object' || value === null) return false
  const { first, later, failed } = value as Record<string, unknown>
  return isTime(first) && isTime(later) && typeof failed === 'boolean'
}

/** The stored profile for this environment, or an empty one. */
export function loadProfile(env: string, storage: ProfileStorage | null): DelegateProfile {
  try {
    const stored: unknown = JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null')
    if (typeof stored === 'object' && stored !== null) {
      const { env: storedEnv, times } = stored as Record<string, unknown>
      if (storedEnv === env && typeof times === 'object' && times !== null) {
        const { CPU, GPU } = times as Record<string, unknown>
        if (isTimes(CPU) && isTimes(GPU)) return { env, times: { CPU, GPU } }
      }
    }
  } catch {
    // Unreadable or malformed: measure again.
  }
  return emptyProfile(env)
}

export function saveProfile(profile: DelegateProfile, storage: ProfileStorage | null): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(profile))
  } catch {
    // Full or blocked storage only means measuring again next time.
  }
}
