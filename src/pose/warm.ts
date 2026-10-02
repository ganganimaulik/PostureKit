// docs/SPEC.md §11: after the first load the whole app works offline. The pose runtime and model
// are far over the service worker's precache limit, so it caches them the first time they are
// fetched (vite.config.ts). This fetches them in the background as soon as the service worker
// controls the page, so detection works offline even on a device that hasn't run it yet.

import { MODEL_PATH, WASM_BASE } from './assets'

/** The service worker's runtime cache for /mediapipe/ and /models/ (vite.config.ts). */
export const POSE_CACHE = 'pose-assets'

/** Let the app settle before downloading about 40 MB. */
const DELAY_MS = 5000

/** Reads a response to the end without keeping it: the service worker stores its own copy. */
async function drain(response: Response): Promise<void> {
  const reader = response.body?.getReader()
  if (!reader) return
  for (;;) {
    const { done } = await reader.read()
    if (done) return
  }
}

/** The files MediaPipe will load on this device (SIMD or not), then the model. */
export async function warmPoseAssets(): Promise<void> {
  const { FilesetResolver } = await import('@mediapipe/tasks-vision')
  const fileset = await FilesetResolver.forVisionTasks(WASM_BASE)
  for (const url of [fileset.wasmLoaderPath, fileset.wasmBinaryPath, MODEL_PATH]) {
    if (await caches.match(url, { cacheName: POSE_CACHE, ignoreVary: true })) continue
    const response = await fetch(url)
    if (response.ok) await drain(response)
  }
}

const saveData = (): boolean =>
  (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true

/** Runs the warm-up once the service worker controls the page (it claims it on first install). */
export function warmPoseAssetsWhenControlled(): void {
  const container = navigator.serviceWorker
  if (!container || saveData()) return
  const start = () =>
    setTimeout(() => {
      if (navigator.onLine) warmPoseAssets().catch(() => undefined)
    }, DELAY_MS)
  if (container.controller) start()
  else container.addEventListener('controllerchange', start, { once: true })
}
