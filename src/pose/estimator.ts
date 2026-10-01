// One pose estimator for the whole app (docs/SPEC.md §7), created on first use so MediaPipe only
// loads on the capture and analyse screens. The fake one is used when VITE_POSE_ESTIMATOR=fake.
// Loading status is shared through a tiny store so any screen can show progress.

import { useSyncExternalStore } from 'react'
import { FEATURES } from '@/config'
import type { LoadProgress, PoseEstimator } from './types'

export type PoseStatus =
  | { state: 'idle' }
  | { state: 'loading'; progress?: LoadProgress }
  | { state: 'ready' }
  | { state: 'error'; message: string }

let status: PoseStatus = { state: 'idle' }
const listeners = new Set<() => void>()

function setStatus(next: PoseStatus) {
  status = next
  for (const listener of listeners) listener()
}

let estimator: Promise<PoseEstimator> | null = null

async function create(): Promise<PoseEstimator> {
  if (FEATURES.poseEstimator === 'fake') return new (await import('./fake')).FakePoseEstimator()
  return new (await import('./mediapipe')).MediaPipePoseEstimator()
}

/** The loaded estimator. Starts loading on first call; later calls share it. */
export function loadPoseEstimator(): Promise<PoseEstimator> {
  estimator ??= (async () => {
    setStatus({ state: 'loading' })
    try {
      const instance = await create()
      await instance.load((progress) => setStatus({ state: 'loading', progress }))
      setStatus({ state: 'ready' })
      return instance
    } catch (error) {
      estimator = null
      setStatus({
        state: 'error',
        message: error instanceof Error ? error.message : 'The pose model could not be loaded.',
      })
      throw error
    }
  })()
  return estimator
}

/** Loading state for progress messages. */
export function usePoseStatus(): PoseStatus {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => status,
    () => status,
  )
}

/** "Downloading pose model… 45 %", or a short status line. */
export function describePoseStatus(current: PoseStatus): string {
  switch (current.state) {
    case 'idle':
      return 'Pose model not loaded yet.'
    case 'ready':
      return 'Pose model ready.'
    case 'error':
      return current.message
    case 'loading': {
      const progress = current.progress
      if (progress?.stage === 'runtime') return 'Starting the pose model…'
      if (progress?.loaded !== undefined && progress.total) {
        return `Downloading the pose model… ${Math.round((progress.loaded / progress.total) * 100)} %`
      }
      return 'Loading the pose model…'
    }
  }
}

/** For tests: forget the instance and status. */
export function resetPoseEstimator(): void {
  estimator = null
  setStatus({ state: 'idle' })
}
