import { defineConfig, devices } from '@playwright/test'

const PORT = 4175

/**
 * `npm run test:photos`: real MediaPipe on the photos in local-fixtures/ (git-ignored, so this
 * never runs in CI). Writes screenshots and summary.md to test-results/photos/.
 */
export default defineConfig({
  testDir: 'e2e-photos',
  outputDir: 'test-results/photos-output',
  timeout: 300_000,
  workers: 1,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    // Full Chromium in new headless mode uses the real GPU; the default headless shell renders
    // WebGL in software (SwiftShader), which makes GPU timings meaningless.
    channel: 'chromium',
    serviceWorkers: 'block',
    viewport: { width: 1440, height: 1000 },
    baseURL: `http://localhost:${PORT}`,
  },
  webServer: {
    // Mode `photos`: a production build with real MediaPipe that also exposes Konva for tests.
    command: `npx vite build --mode photos --outDir dist-photos && npx vite preview --outDir dist-photos --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
