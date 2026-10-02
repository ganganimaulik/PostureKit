// Service worker registration (vite-plugin-pwa, docs/SPEC.md §11): the app works offline after
// the first load, and a new version waits for the clinician to reload instead of reloading
// under them mid-assessment.

import { toast } from 'sonner'
import { registerSW } from 'virtual:pwa-register'
import { FEATURES } from '@/config'
import { warmPoseAssetsWhenControlled } from '@/pose/warm'
import { setUpdate } from './pwa-state'

/** Clinic tablets keep the app open for days: look for a new version every hour. */
const UPDATE_CHECK_MS = 60 * 60 * 1000

export function registerServiceWorker(): void {
  const updateServiceWorker = registerSW({
    onNeedRefresh: () => setUpdate(() => updateServiceWorker(true)),
    onOfflineReady: () => toast.success('PostureKit now works offline on this device.'),
    onRegisteredSW: (_url, registration) => {
      if (!registration) return
      setInterval(() => {
        if (navigator.onLine) void registration.update()
      }, UPDATE_CHECK_MS)
      if (FEATURES.poseEstimator === 'mediapipe') warmPoseAssetsWhenControlled()
    },
  })
}
