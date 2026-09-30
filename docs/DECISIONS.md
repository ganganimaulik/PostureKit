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

- **M1 (done): evaluate status on the displayed value**, and mark partially sourced ranges
  `validated: false` with a note. See the M1 entries below.
- **M7: offline model availability.** A CacheFirst runtime route only stores the model and WASM
  after first use. For "works offline after the first load", warm that cache in the background
  after the first visit (only the SIMD or no-SIMD WASM pair the browser will use).

## 2026-10-01 · M1

- **Core layout.** `src/core/geometry` (vectors, angles, level frame, vertical reference, scale),
  `src/core/protocols` (keypoint indices, view and landmark registry, estimators, templates,
  facing direction, initial landmarks, view review and finalize checks) and
  `src/core/measurements` (definitions, registry, engine, defaults, evaluation, observations,
  improvement). Other layers import from `@/core`.
- **Degenerate geometry is reported, not zeroed.** Primitives return NaN for zero-length vectors
  or coincident points (`atan2(0, 0)` would silently give 0), and the engine reports
  `reason: 'degenerate'`. Other reasons: `missing-view`, `excluded`, `missing-landmarks`,
  `needs-calibration`.
- **Rounding.** Status is rated on the value as displayed (1 decimal), so "50.0°" is never
  borderline. Comparisons and the right-vs-left difference also use displayed values.
- **Range model.** Borderline bounds enclose the normal range. An unset normal bound is
  unbounded; an unset borderline bound falls back to the normal bound (no band on that side).
  So "normal 0–30, borderline -10 to 0" (trunk_incline) is stored as normal 0–30 plus
  borderlineMin -10, and "normal ≥ 50, borderline 48–50" as normalMin 50 plus borderlineMin 48. A
  row with no normal bound at all is unrated.
- **Symmetric means lowerAbs.** Ranges for "lower abs(v)" measurements compare abs(value). The
  signed "-10 to 10" defaults (thigh_angle, forearm_angle) are stored as abs ≤ 10, which is
  equivalent. The M5 settings form should only offer magnitude bounds for these.
- **Range precedence is per (measurement, sex) cell**, matching the Settings table: clinic row
  for the patient's sex, then the default for that sex, then the clinic `any` row, then the
  default `any`. Other and unspecified sex use `any` only. Clinic rows count as validated.
- **Validated flags.** Ranges that mix a cited bound with a placeholder bound (calcaneal_vertical
  borderline, knee_sagittal flexion side) are `validated: false`, with a note saying which part is
  the placeholder. The q_angle `any` row (12–18, the union) is `validated: true`: it is derived
  from the cited ranges and the spec does not mark it PLACEHOLDER.
- **Plumb lines.** `plumbOffsetPx` (level-frame px, positive image-right) applies to every plumb
  line, including the front and back views, since the editor's plumb line is draggable in all
  views. Signs follow the spec's raw image-right convention, with side words from the view: front
  - means the patient's left, back + means the patient's right, side views + means anterior.
- **Shoulder height in cm.** Only `shoulder_level_ant` gets the secondary cm value (positive =
  left higher), and only when calibrated, as the spec says. `shoulder_level_post` doesn't.
- **knee_sagittal side test.** The sign is the side of the GT–LM line the LFE is on, taken at the
  LFE's height, times anteriorSign. It is degenerate when GT and LM are level.
- **Facing direction** uses image x, and only keypoints with visibility ≥ 0.5 (the post-capture
  check's threshold). Nose–ear, then toe–heel, then the view default.
- **Initial landmarks.** Estimators work in the level frame, so "up" and "posterior" follow the roll
  correction. A landmark whose keypoints are missing falls back to its template position.
  Manual-only landmarks (ASIS_S, PSIS_S, SCR_TOP, SCR_MID) are never auto-placed, not even from a
  template. Otherwise optional measurements would report values from unplaced points.
- **Templates.** posterior_feet uses the spec's numbers. The other views use rough proportions
  for a figure spanning 84 % of the image height (sitting: image fractions). These are
  placement guesses, not clinical values; all tunable constants are in
  `src/core/protocols/constants.ts`.
- **Deferred to M3.** Left/right sanity and near-side selection belong to `pose/postprocess.ts`
  (SPEC §7). `initialLandmarks` takes the resulting `nearSide` and `anteriorSign`, and facing
  derivation (needed for golden test 3) is already in core.
- **Observation wording.** Level measurements follow the spec's example ("Shoulders (front view):
  right side lower by 2.9°.") with no reference; everything else ends with "(reference …)". CVA
  below range reads "Forward head posture (…): CVA 42.3° (reference ≥ 50°).". Side-view
  sentences carry the side in the view phrase; bilateral front, back and heel sentences start
  with Right/Left. A calibrated shoulder level adds the height in cm. All text stays editable.
- **Improvement.** The 1° / 0.5 cm threshold applies to the change in the quantity being judged:
  the value (higher), abs(value) (lowerAbs), or distance to the normal range (towardRange). That
  is never looser than the raw change, and it avoids calling -0.8° → +0.9° "worse". Returns
  null when a towardRange measurement has no range.
- **Finalize checks.** Every non-optional view must be captured or excluded (posterior_feet is
  optional), and every included view must have all required landmarks confirmed.
- **Protocol data includes UI text.** View labels and phrases, landmark labels and palpation
  hints, measurement labels and one-line appendix definitions live in the registries, so the
  editor and the M6 report appendix read them from core.
- **Testing.** Property tests use a seeded PRNG in `src/core/test-helpers.ts` rather than a new
  dependency. Beyond the spec's properties, they also check that mirroring with the facing
  flipped leaves every side-view measurement unchanged, and that sideways and heel angles change
  sign. oxlint's Vitest rules allow `expect(value, message)` and treat `expect*` helpers as
  assertions.
- **Coverage is enforced.** `npm run check` (and CI) runs Vitest with coverage; `src/core` must
  stay at 90 % or more for statements, branches, functions and lines.
