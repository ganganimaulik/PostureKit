import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

/**
 * docs/SPEC.md §11: installable, the app shell and every route precached, and the pose runtime
 * and model (far over the precache size limit) cached on first use from their versioned paths.
 * Patient data stays in IndexedDB: nothing else is cached at runtime.
 */
const pwa = VitePWA({
  registerType: 'prompt',
  injectRegister: false,
  // The manifest icons and the manifest itself are precached by the plugin.
  includeAssets: ['apple-touch-icon.png'],
  manifest: {
    name: 'PostureKit',
    short_name: 'PostureKit',
    description: 'Photo-based posture assessment for clinics.',
    lang: 'en',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [
      { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
      { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: {
    // The UI font (woff2) and the report fonts (ttf) included, so PDFs can be made offline.
    globPatterns: ['**/*.{js,css,html,svg,woff2,ttf}'],
    globIgnores: ['mediapipe/**', 'models/**'],
    navigateFallback: 'index.html',
    // Control the page on first install, so src/pose/warm.ts can fill the pose cache.
    clientsClaim: true,
    cleanupOutdatedCaches: true,
    runtimeCaching: [
      {
        urlPattern: /\/(mediapipe|models)\//,
        handler: 'CacheFirst',
        // Must match POSE_CACHE in src/pose/warm.ts.
        options: {
          cacheName: 'pose-assets',
          // MediaPipe loads its runtime with a crossorigin script, which sends an Origin header
          // the warm-up's fetch() doesn't; a `Vary: Origin` response would then never match.
          // These files are immutable (versioned paths), so the variation doesn't matter.
          matchOptions: { ignoreVary: true },
          expiration: { maxEntries: 12, purgeOnQuotaError: true },
          cacheableResponse: { statuses: [200] },
        },
      },
    ],
  },
})

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  // `--mode lan` (npm run dev:lan): https with a self-signed certificate on the local network,
  // because cameras need a secure context off localhost (docs/SPEC.md §11).
  plugins: [
    react(),
    tailwindcss(),
    ...(mode === 'lan' ? [basicSsl()] : []),
    // Unit tests never load the service worker modules.
    ...(mode === 'test' ? [] : [pwa]),
  ],
  server: mode === 'lan' ? { host: true } : undefined,
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'core',
          environment: 'node',
          include: ['src/core/**/*.test.ts'],
        },
      },
      {
        // Node, not jsdom: fake-indexeddb only round-trips Blobs with Node's own Blob.
        extends: true,
        test: {
          name: 'data',
          environment: 'node',
          include: ['src/data/**/*.test.ts'],
          setupFiles: ['fake-indexeddb/auto'],
        },
      },
      {
        // PDF rendering and font checks run in Node, with the font files from public/fonts.
        extends: true,
        test: {
          name: 'pdf',
          environment: 'node',
          include: ['src/features/reports/pdf/**/*.test.{ts,tsx}'],
        },
      },
      {
        extends: true,
        test: {
          name: 'app',
          environment: 'jsdom',
          include: ['src/**/*.test.{ts,tsx}'],
          // The data project runs src/data's .ts tests; its hook tests (.tsx) need jsdom.
          exclude: ['src/core/**', 'src/data/**/*.test.ts', 'src/features/reports/pdf/**'],
          setupFiles: ['./src/test/setup.ts'],
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/components/ui/**',
        'src/test/**',
        'src/**/*.test.{ts,tsx}',
        'src/core/test-helpers.ts',
        // Type-only modules and barrels have no runtime code to cover.
        'src/**/index.ts',
        'src/**/types.ts',
      ],
      reporter: ['text-summary', 'html'],
      // docs/SPEC.md §13 M1: at least 90 % coverage of src/core.
      thresholds: {
        'src/core/**': { statements: 90, branches: 90, functions: 90, lines: 90 },
      },
    },
  },
}))
