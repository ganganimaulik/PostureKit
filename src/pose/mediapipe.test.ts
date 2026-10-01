import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadProfile, type ProfileStorage } from './delegates'
import { MEDIAPIPE_MODEL, MediaPipePoseEstimator } from './mediapipe'

type Delegate = 'CPU' | 'GPU'

// A stand-in for tasks-vision: each delegate has a cost per detection and can be made to fail.
const mp = vi.hoisted(() => ({
  clock: 0,
  cost: { CPU: { first: 220, later: 110 }, GPU: { first: 6300, later: 45 } },
  failCreate: new Set<string>(),
  failDetect: new Set<string>(),
  nobody: false,
  created: [] as string[],
  detections: [] as string[],
}))

vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: { forVisionTasks: async () => ({}) },
  PoseLandmarker: {
    createFromOptions: async (
      _vision: unknown,
      options: { baseOptions: { delegate: Delegate } },
    ) => {
      const delegate = options.baseOptions.delegate
      if (mp.failCreate.has(delegate)) throw new Error(`${delegate} failed to start`)
      mp.created.push(delegate)
      let warm = false
      return {
        close: () => {},
        detect: () => {
          if (mp.failDetect.has(delegate)) throw new Error(`${delegate} failed`)
          mp.detections.push(delegate)
          mp.clock += warm ? mp.cost[delegate].later : mp.cost[delegate].first
          warm = !mp.nobody
          const point = { x: 0.5, y: 0.5, visibility: 0.9 }
          return { landmarks: mp.nobody ? [] : [Array.from({ length: 33 }, () => point)] }
        },
      }
    },
  },
}))

const storage = (): ProfileStorage => {
  const items = new Map<string, string>()
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
  }
}

const photo = { width: 1000, height: 2000 } as HTMLCanvasElement

const estimator = (store: ProfileStorage) =>
  new MediaPipePoseEstimator({ storage: store, now: () => mp.clock })

async function detect(instance: MediaPipePoseEstimator, photos: number): Promise<void> {
  for (let i = 0; i < photos; i++) await instance.detectImage(photo)
}

const env = () => `${MEDIAPIPE_MODEL} /mediapipe/1.0.1 ${navigator.userAgent}`

beforeEach(() => {
  vi.stubGlobal('fetch', async () => new Response(new Uint8Array([1, 2, 3])))
  Object.assign(mp, { clock: 0, nobody: false, created: [], detections: [] })
  mp.failCreate.clear()
  mp.failDetect.clear()
})

afterEach(() => vi.unstubAllGlobals())

describe('MediaPipePoseEstimator delegates', () => {
  it('measures both delegates on this device, then uses the faster one', async () => {
    const store = storage()
    const first = estimator(store)
    await detect(first, 5)
    expect(mp.detections).toEqual(['CPU', 'CPU', 'GPU', 'GPU', 'GPU'])
    expect(loadProfile(env(), store).times).toEqual({
      CPU: { first: 220, later: 110, failed: false },
      GPU: { first: 6300, later: 45, failed: false },
    })
    first.dispose()

    mp.detections = []
    mp.created = []
    await detect(estimator(store), 5)
    expect(mp.created).toEqual(['CPU'])
    expect(mp.detections).toEqual(['CPU', 'CPU', 'CPU', 'CPU', 'CPU'])
  })

  it('stops trying a GPU that fails to start', async () => {
    mp.failCreate.add('GPU')
    const store = storage()
    await detect(estimator(store), 4)
    expect(mp.detections).toEqual(['CPU', 'CPU', 'CPU', 'CPU'])
    expect(loadProfile(env(), store).times.GPU.failed).toBe(true)

    mp.failCreate.clear()
    mp.created = []
    await detect(estimator(store), 3)
    expect(mp.created).toEqual(['CPU'])
  })

  it('retries a detection on the CPU when the GPU fails on first use', async () => {
    mp.failDetect.add('GPU')
    const store = storage()
    const instance = estimator(store)
    await detect(instance, 2)
    // The third photo tries the GPU, which fails, so the CPU detects it instead.
    const poses = await instance.detectImage(photo)
    expect(poses).toHaveLength(1)
    expect(instance.delegate).toBe('CPU')
    expect(loadProfile(env(), store).times.GPU.failed).toBe(true)
  })

  it('falls back to the GPU when the CPU fails to start', async () => {
    mp.failCreate.add('CPU')
    const instance = estimator(storage())
    await detect(instance, 1)
    expect(instance.delegate).toBe('GPU')
  })

  it('fails to load when neither delegate starts', async () => {
    mp.failCreate.add('CPU')
    mp.failCreate.add('GPU')
    await expect(estimator(storage()).load()).rejects.toThrow('failed to start')
  })

  it('adds warm-up on a photo without a person to the first timed detection', async () => {
    mp.nobody = true
    const store = storage()
    const instance = estimator(store)
    expect(await instance.detectImage(photo)).toEqual([])
    expect(loadProfile(env(), store).times.CPU.first).toBeNull()
    mp.nobody = false
    await instance.detectImage(photo)
    // Both detections ran cold in the stand-in: 220 ms each.
    expect(loadProfile(env(), store).times.CPU.first).toBe(440)
  })
})
