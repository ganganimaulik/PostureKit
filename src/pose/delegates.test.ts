import { describe, expect, it } from 'vitest'
import {
  browserStorage,
  chooseDelegate,
  emptyProfile,
  loadProfile,
  PHOTOS_PER_SESSION,
  recordDetection,
  recordFailure,
  saveProfile,
  type Delegate,
  type DelegateProfile,
  type ProfileStorage,
} from './delegates'

/** Runs one session of photos and returns the delegate used for each. */
function session(
  profile: DelegateProfile,
  costs: Record<Delegate, { first: number; later: number }>,
  photos: number,
): { used: Delegate[]; profile: DelegateProfile } {
  const used: Delegate[] = []
  let running: Delegate | null = chooseDelegate(profile, { running: null, warm: false, done: 0 })
  let warm = false
  for (let done = 0; done < photos; done++) {
    const delegate = chooseDelegate(profile, { running, warm, done })
    if (delegate !== running) warm = false
    running = delegate
    profile = recordDetection(
      profile,
      delegate,
      warm ? costs[delegate].later : costs[delegate].first,
      !warm,
    )
    warm = true
    used.push(delegate)
  }
  return { used, profile }
}

const memoryStorage = (): ProfileStorage & { items: Map<string, string> } => {
  const items = new Map<string, string>()
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
  }
}

describe('chooseDelegate', () => {
  it('works the expected wait out for the largest protocol', () => {
    expect(PHOTOS_PER_SESSION).toBe(10)
  })

  it('measures the CPU, tries the GPU from the third photo, then keeps the faster', () => {
    // Apple M2 Pro: the GPU compiles its shaders on its first detection.
    const costs = { CPU: { first: 220, later: 110 }, GPU: { first: 6300, later: 45 } }
    const first = session(emptyProfile('env'), costs, 5)
    // The last photo stays on the warmed-up GPU: 45 ms beats starting the CPU again.
    expect(first.used).toEqual(['CPU', 'CPU', 'GPU', 'GPU', 'GPU'])
    expect(first.profile.times).toEqual({
      CPU: { first: 220, later: 110, failed: false },
      GPU: { first: 6300, later: 45, failed: false },
    })
    // Next session: 0.22 + 4 × 0.11 s on the CPU beats 6.3 + 4 × 0.045 s on the GPU.
    expect(session(first.profile, costs, 5).used).toEqual(['CPU', 'CPU', 'CPU', 'CPU', 'CPU'])
  })

  it('switches to the GPU when it saves time over a session', () => {
    // A slow CPU with a decent GPU, e.g. an older tablet.
    const costs = { CPU: { first: 1500, later: 1200 }, GPU: { first: 2500, later: 150 } }
    const first = session(emptyProfile('env'), costs, 5)
    expect(first.used).toEqual(['CPU', 'CPU', 'GPU', 'GPU', 'GPU'])
    expect(session(first.profile, costs, 2).used).toEqual(['GPU', 'GPU'])
  })

  it('never tries the GPU on the first photo of a session', () => {
    let profile = recordDetection(emptyProfile('env'), 'CPU', 200, true)
    profile = recordDetection(profile, 'CPU', 100, false)
    expect(chooseDelegate(profile, { running: 'CPU', warm: false, done: 0 })).toBe('CPU')
    expect(chooseDelegate(profile, { running: 'CPU', warm: true, done: 1 })).toBe('GPU')
  })

  it('finishes measuring the running delegate first', () => {
    const profile = recordDetection(emptyProfile('env'), 'GPU', 3000, true)
    expect(chooseDelegate(profile, { running: 'GPU', warm: true, done: 1 })).toBe('GPU')
  })

  it('skips delegates that failed on this device', () => {
    const gpuFailed = recordFailure(emptyProfile('env'), 'GPU')
    expect(chooseDelegate(gpuFailed, { running: 'CPU', warm: true, done: 3 })).toBe('CPU')
    const cpuFailed = recordFailure(emptyProfile('env'), 'CPU')
    expect(chooseDelegate(cpuFailed, { running: null, warm: false, done: 0 })).toBe('GPU')
    expect(
      chooseDelegate(recordFailure(cpuFailed, 'GPU'), { running: null, warm: false, done: 0 }),
    ).toBe('CPU')
  })
})

describe('recordDetection', () => {
  it('keeps a running average of the first and later times', () => {
    let profile = recordDetection(emptyProfile('env'), 'CPU', 100, false)
    profile = recordDetection(profile, 'CPU', 200, false)
    expect(profile.times.CPU.later).toBe(130)
    expect(profile.times.CPU.first).toBeNull()
    expect(profile.times.GPU).toEqual({ first: null, later: null, failed: false })
  })
})

describe('profile storage', () => {
  it('round-trips the profile for the same environment', () => {
    const storage = memoryStorage()
    const profile = recordFailure(recordDetection(emptyProfile('env'), 'CPU', 210, true), 'GPU')
    saveProfile(profile, storage)
    expect(loadProfile('env', storage)).toEqual(profile)
  })

  it('starts measuring again for a new model, runtime or browser', () => {
    const storage = memoryStorage()
    saveProfile(recordDetection(emptyProfile('old'), 'CPU', 210, true), storage)
    expect(loadProfile('new', storage)).toEqual(emptyProfile('new'))
  })

  it('ignores missing, malformed or unavailable storage', () => {
    const storage = memoryStorage()
    expect(loadProfile('env', storage)).toEqual(emptyProfile('env'))
    storage.items.set('posturekit.pose-delegates', '{not json')
    expect(loadProfile('env', storage)).toEqual(emptyProfile('env'))
    storage.items.set(
      'posturekit.pose-delegates',
      JSON.stringify({ env: 'env', times: { CPU: { first: -1, later: null, failed: false } } }),
    )
    expect(loadProfile('env', storage)).toEqual(emptyProfile('env'))
    expect(loadProfile('env', null)).toEqual(emptyProfile('env'))
    const full: ProfileStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
    }
    expect(() => saveProfile(emptyProfile('env'), full)).not.toThrow()
  })

  it('uses localStorage in the browser', () => {
    expect(browserStorage()).toBe(globalThis.localStorage)
  })
})
