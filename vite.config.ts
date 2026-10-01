import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  // `--mode lan` (npm run dev:lan): https with a self-signed certificate on the local network,
  // because cameras need a secure context off localhost (docs/SPEC.md §11).
  plugins: [react(), tailwindcss(), ...(mode === 'lan' ? [basicSsl()] : [])],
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
