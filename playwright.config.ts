import { defineConfig, devices } from '@playwright/test'

const PORT = 4174
const CI = !!process.env.CI

/**
 * E2E runs against a production build made with `--mode e2e` (.env.e2e selects the fake pose
 * estimator), served by `vite preview`. Chromium only for now, at the three layout sizes.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI
    ? [['github'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'on-first-retry',
    // The production build registers a service worker; only e2e/offline.spec.ts lets it run.
    serviceWorkers: 'block',
    // Chromium's fake camera, so the capture dialog can be tested without hardware.
    permissions: ['camera'],
    launchOptions: {
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    },
  },
  // Tests tagged @wide need the desktop/tablet sidebar; @phone tests need the phone sheet.
  projects: [
    {
      name: 'desktop',
      grepInvert: /@phone/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      // iPad Pro 11" in portrait: the main capture device.
      name: 'tablet',
      grepInvert: /@phone/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 834, height: 1194 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: 'phone',
      grepInvert: /@wide/,
      use: { ...devices['Pixel 7'] },
    },
  ],
  webServer: {
    command: `npm run build:e2e && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !CI,
    timeout: 180_000,
  },
})
