# Decisions

Short dated entries: what was decided, and why. Newest last.

## 2026-10-01 · M0

- **Repo and workflow.** Private GitHub repo `ganganimaulik/PostureKit`; one `M<n>: …` commit per
  milestone pushed straight to `main` (user's choice). CI runs on every push.
- **Node 24 via `.nvmrc`; `engines.node` is `24.x`.** The machine default is Node 26, so commands
  run with Node 24 explicitly; `24.x` also pins the Node version Vercel picks.
- **TypeScript stays on 6.0.x** as pinned by the template (`~6.0.2`, installed 6.0.3), although 7.0
  is on npm. `strict` is set explicitly even though TS 6 defaults to it.
- **`noUncheckedIndexedAccess` is on.** Keypoint and landmark arrays are index-heavy; this forces
  missing points to be handled. shadcn's code compiles with it.
- **`@/*` alias uses `paths` without `baseUrl`**: TypeScript 6 makes `baseUrl` a deprecation error.
  The alias is repeated in the root `tsconfig.json` so the shadcn CLI can read it.
- **Purity of `src/core` is enforced by the compiler and the linter.** `tsconfig.core.json`
  compiles `src/core` with only the ES2023 lib and no types, so DOM, Node or `console` use fails
  `tsc -b`. oxlint's `no-restricted-imports` override blocks UI, storage and browser libraries and
  imports from outside `src/core`. A second override stops components and features importing
  `dexie`, `dexie-react-hooks` or `@/data/db`.
- **shadcn/ui on Base UI (`base-nova`, neutral, CSS variables).** It's the shadcn 4.21 CLI default
  (`-b base -p nova`). Base UI is actively maintained; Radix and React Aria are the alternatives.
  shadcn installs its own `cn` package (shadcn-ui/cn, maintained by shadcn) in place of
  clsx + tailwind-merge; `src/lib/utils.ts` re-exports it.
- **shadcn adjustments.** The sonner wrapper no longer uses next-themes (the app is light-only for
  now); the sidebar no longer writes a `sidebar_state` cookie (no server reads it, and it would be
  sent to the static host); `useIsMobile` is rebuilt on `useSyncExternalStore` (no setState in
  an effect, correct on first render). `shadcn` and `tw-animate-css` are devDependencies (build-time CSS).
- **Geist Variable font (via fontsource)** comes with the base-nova preset. It is bundled, so it
  works offline. This is the UI font; report fonts are chosen in M6.
- **Sidebar breakpoints.** Desktop (≥ 1280 px) opens expanded, tablet (768–1279 px) opens as an
  icon rail to leave room for capture and the editor, phone (< 768 px) uses a sheet. A manual
  toggle holds until the viewport crosses the desktop breakpoint.
- **Routes.** `/setup` (first run) sits outside the shell. Shell routes: `/`, `/patients`,
  `/patients/:patientId`, `/settings`, `/assessments/:assessmentId/:step` (lazy, object-form
  `lazy`), `*` → not found. A pathless child route with its own `ErrorBoundary` keeps the sidebar
  usable when a page throws. The root route has a `HydrateFallback`, which lazy routes need on first load.
- **fetch-models.** The model is verified against the size and MD5 that Google Cloud Storage
  publishes (30,664,242 bytes, md5 `453dec4d…fa516`), downloaded to a `.part` file and renamed.
  `predev` warns and continues when offline; `prebuild` (`--strict`) fails. Stale WASM versions
  and model files are removed. `WASM_BASE` has no trailing slash because MediaPipe appends
  `/vision_wasm_internal.js`. Paths are prefixed with `import.meta.env.BASE_URL`.
- **`src/pose/assets.ts` is committed** even though it is generated, so a fresh clone typechecks
  without running the script; the script rewrites it only when the content changes.
- **The whole tasks-vision `wasm/` folder is copied, as the spec says** (SIMD, no-SIMD and
  module builds, about 35 MB). Browsers only fetch the SIMD or no-SIMD pair.
- **E2E runs against `vite build --mode e2e`** (into `dist-e2e/`) served by `vite preview` on port
  4174; `.env.e2e` and `.env.test` set `VITE_POSE_ESTIMATOR=fake`. Chromium only for now, with
  desktop (1440×900), tablet (834×1194 touch) and phone (Pixel 7) projects; `@wide` and `@phone`
  tags pick layout-specific tests.
- **npm 11 install-script allowlist.** `fsevents` (optional dependency of Vite) is denied in
  `allowScripts`; it ships a prebuilt binary that loads without its build step.
- **Initial bundle baseline** is 165 kB gzipped (514 kB minified), mostly react-dom, react-router
  and Base UI. Vite's 500 kB (minified) chunk warning is left on as a nudge; a real gzip budget
  check against the 300 kB target comes in M7.

## Flagged for later milestones

- **M1: evaluate status on the displayed value.** Values display to 1 decimal. Rating the status
  on the rounded value means a CVA shown as "50.0°" can never be labelled borderline.
- **M1: partially sourced ranges.** calcaneal_vertical (borderline bounds) and knee_sagittal
  (flexion side) mix a cited bound with a PLACEHOLDER bound. Plan: `validated: false` plus a
  `sourceNote` naming which bound is the placeholder.
- **M7: offline model availability.** A CacheFirst runtime route only stores the model and WASM
  after first use. For "works offline after the first load", warm that cache in the background
  after the first visit (only the SIMD or no-SIMD WASM pair the browser will use).
