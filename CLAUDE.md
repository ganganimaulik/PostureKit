# PostureKit

Browser-only PWA for photo-based standing and sitting posture assessments in clinics. One
clinician, one device, no backend: all data lives in IndexedDB; backups are zip files.

- `docs/SPEC.md`: the build brief, verbatim. It is the source of truth; never edit it.
- `docs/PROGRESS.md`: milestone checklist. `docs/DECISIONS.md`: dated decisions and deviations.

## Working rules

- One milestone (SPEC §13) per session. Finish it, run `npm run check` (plus `npm run test:e2e`
  where relevant), update `docs/PROGRESS.md`, commit `M<n>: <summary>` straight to `main`, push,
  confirm CI is green, then STOP and report: what was built, a manual test checklist, known
  issues, decisions made, and what you need for the next milestone.
- Spec ambiguous, or a library behaves differently: choose the simplest option consistent with the
  spec, log it in `docs/DECISIONS.md`, continue. Ask only for product decisions or irreversible steps.
- Never invent clinical formulas or reference values. Implement SPEC §8 exactly; anything missing
  stays "clinic-defined" and gets a DECISIONS.md entry.
- Never mention GaitON or Auptimo in code, UI copy or reports.
- Several dependencies are newer than your training data. Read the installed version's types,
  README or CHANGELOG in `node_modules` before coding against it. Don't guess APIs.

## Stack (installed)

Node 24 (`.nvmrc`), npm 11 · Vite 8.3 (Rolldown) · React 19.3 · TypeScript 6.0 (stay on 6.0.x) ·
React Router 8.4, data mode · Tailwind 4.3 via `@tailwindcss/vite` · shadcn CLI 4.21 with Base UI
(`@base-ui/react`, style `base-nova`), lucide-react, sonner, `cn` · `@mediapipe/tasks-vision` 1.0.1 ·
Vitest 5 + Testing Library + fake-indexeddb · Playwright 1.63 · oxlint 1.86 + Prettier 3.
Dexie 4.4 + dexie-react-hooks, fflate 0.8, react-hook-form 7 + zod 4.6, Konva 10 + react-konva 19,
zustand 5, recharts 3, @react-pdf/renderer 4.9; dev: fontkit, unpdf. Later: vite-plugin-pwa.

## Commands

The shell's default Node may be 26. Run `nvm use` first (or put `~/.nvm/versions/node/v24.*/bin`
first on PATH).

| Command                                                | What it does                                                                                                |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                          | Vite dev server (`predev` runs fetch-models; offline it warns and continues)                                |
| `npm run dev:lan`                                      | Same over https on the LAN (self-signed), so an iPad on the network can use its camera                      |
| `npm run build`                                        | `tsc -b` + production build (`prebuild` runs fetch-models `--strict`)                                       |
| `npm run check`                                        | typecheck + oxlint + Prettier check + Vitest with coverage (src/core ≥ 90 %). Must pass before every commit |
| `npm test` / `npm run test:watch` / `npm run coverage` | Vitest (projects `core`, `data`, `pdf`: node; `app`: jsdom)                                                 |
| `npm run test:e2e`                                     | Playwright (desktop, tablet, phone) against a `--mode e2e` build on :4174                                   |
| `npm run test:photos`                                  | Local only: real MediaPipe on `local-fixtures/`; writes `test-results/photos/` (summary.md, screenshots)    |
| `npm run format`                                       | Prettier write                                                                                              |
| `npm run fetch-models`                                 | Copy MediaPipe WASM and download the pose model into `public/`                                              |
| `npx shadcn@4.21.0 add <name>`                         | Add a shadcn component, then run `npm run format`                                                           |

## Folder map

```
src/
  app/            router.tsx (route objects + createAppRouter), layouts/, RouteError, RouteLoading
  config.ts       APP_NAME, ALGORITHM_VERSION, FEATURES (poseEstimator from VITE_POSE_ESTIMATOR)
  core/           PURE TS domain: types, geometry, protocols, measurements (M1)
  pose/           PoseEstimator, mediapipe/fake, postprocess, capture check (M3); assets.ts GENERATED
  data/           db.ts (Dexie schema, private), repositories, hooks.ts, backup.ts (lazy import)
  features/       one folder per feature: dashboard, patients, assessments, capture, editor (zustand
                  store + Konva canvas), review, compare, reports (pdf/ = react-pdf documents)
  components/     shared app components (PageHeader); components/ui/ = shadcn (vendored)
  hooks/          shared hooks (use-media-query, use-mobile for the shadcn sidebar)
  lib/            helpers (utils.ts re-exports cn)
  test/setup.ts   jsdom setup: jest-dom, fake-indexeddb, matchMedia stub
scripts/          fetch-models.mjs
e2e/              Playwright specs (tags: @wide = desktop+tablet, @phone = phone)
e2e-photos/       local-only real-photo run (playwright.photos.config.ts, never in CI)
public/           mediapipe/<version>/ and models/ are git-ignored, filled by fetch-models
local-fixtures/   the user's real test photos (git-ignored)
```

## Conventions

- `src/core` is pure TypeScript: no React, DOM, Node, storage or UI libraries, and no `any`. It
  imports only from `src/core` (relative or `@/core/...`). Enforced twice: `tsconfig.core.json`
  (no DOM/Node libs, so `document`/`console` fail `tsc -b`) and the oxlint override.
- Components and features never import `dexie`, `dexie-react-hooks` or `@/data/db`; they use the
  repositories and hooks exported from `@/data` (oxlint enforces this). Hooks return `undefined`
  while loading and `null` for "not found". Import backup code from `@/data/backup`, only in lazy
  routes or via dynamic `import()`. Show errors with `toast.error(userMessage(error))`. Writes to a
  finalized assessment throw `FinalizedError`; finalized ones render from their `results` snapshot.
- Routes come from `createRoutes()` (fresh objects per router); named-export pages, heavy ones lazy.
- Imports use the `@/` alias (`paths` only: TypeScript 6 makes `baseUrl` a deprecation error).
- Pages start with `<PageHeader>`, which also sets the document title (React 19 `<title>`).
- Layout breakpoints: phone < 768 px (sheet sidebar), tablet 768–1279 px (icon rail), desktop
  ≥ 1280 px (expanded). Use `useMediaQuery(DESKTOP_QUERY)` / `useIsMobile()`, not ad-hoc listeners.
- Side words in UI and reports are always the patient's left/right, never the image's.
- IDs from `crypto.randomUUID()`, timestamps as ISO strings, Blobs (never base64) in storage.
- Tests live next to the code as `*.test.ts(x)`. `data` runs in node (jsdom Blobs don't survive
  fake-indexeddb); its hook tests (`.test.tsx`) run in `app`. `.env.test` and `.env.e2e` set
  `VITE_POSE_ESTIMATOR=fake`. E2E: wait for the next page after async saves; pick files with the
  file chooser; specs typecheck with `tsconfig.e2e.json` (DOM lib for `page.evaluate`).
- Prettier: no semicolons, single quotes, width 100. Commit only after `npm run check` passes.
- Bump `ALGORITHM_VERSION` in `src/config.ts` whenever a formula or estimator constant changes.

## Core API (src/core)

- Registries: `VIEWS` / `PROTOCOLS` (views, landmarks, hints), `MEASUREMENTS` (head-to-foot order),
  `DEFAULT_RANGES`. UI never hard-codes views, landmarks or formulas; add them to the registries.
- Pipeline: `initialLandmarks(view, pose, ctx)` → editor → `computeResults(protocol, views)` →
  `evaluateResults(results, { sex, overrides })` → `generateObservations(evaluated)`;
  `compareValues` and `bilateralPairs` for compare and the R-vs-L table; `formatValue` and
  `formatRange` for display; `reviewView` and `finalizeBlockers` for view status.
- Drawing: `measurementShapes(result, input)` (editor and report photos), `viewMeasurements`,
  `guidedSteps`, `plumbLine`, `levelGrid`. Each measurement declares its `overlay` geometry.
- Result keys are `${id}` or `${id}_r` / `${id}_l`; ranges key on the base id.

## Gotchas (SPEC §12, plus what we found)

- Newer than training data: Vite 8 (Rolldown-based), React Router 8 (ESM-only, import from
  `react-router`, middleware on by default), Tailwind v4 (CSS-first config, no
  `tailwind.config.js`), Zod 4, Vitest 5, `@mediapipe/tasks-vision` 1.x, Dexie 4. The create-vite
  template ships oxlint and TypeScript 6.0. TypeScript 7 exists but parts of the ecosystem don't
  support it yet: stay on 6.0.x. Check installed versions before coding against them.
- React Router 8: `RouterProvider` comes from `react-router/dom`; everything else from
  `react-router`. Lazy routes on first load need a `HydrateFallback` (the root route has one).
- TypeScript 6 defaults: `strict` on, `types: []`, `noUncheckedSideEffectImports`; `baseUrl` is
  deprecated. We also enable `noUncheckedIndexedAccess`.
- shadcn 4 installs `cn` (shadcn's class merger) instead of clsx + tailwind-merge, and imports
  `shadcn/tailwind.css` (keep `shadcn` as a devDependency). Its sonner wrapper wanted next-themes;
  ours is light-only. Its sidebar cookie write was removed (no server).
- npm 11 install-script allowlist: `allowScripts` in package.json (fsevents is denied; it ships a
  prebuilt binary).
- MediaPipe coordinates are normalised; image y points down; MediaPipe "left" is the subject's
  left, which is on the image's right in a front view.
- MediaPipe joins `${WASM_BASE}/vision_wasm_internal.js` (no trailing slash) and picks the SIMD or
  no-SIMD build at runtime. The delegate is measured per device (`src/pose/delegates.ts`): the
  GPU compiles shaders on its first detection (6 s cold on an M2 Pro, 0.5 s once cached).
- Playwright's default headless shell renders WebGL in software (SwiftShader); `channel:
'chromium'` uses the real GPU. Chromium fakes a camera with `--use-fake-device-for-media-stream`.
- An overlay positioned over a photo or video needs a box sized by it (`self-start` in grid/flex).
- Apply EXIF orientation before detection.
- Konva: scale point radius and stroke width by 1 / stage scale; set `pixelRatio` for crisp exports.
  react-konva only re-applies props that changed, so after a drop put the node where the store
  has it. Opacity-0 shapes still get hits (44 px targets). Konva sets no `touch-action`.
- Konva hit-tests against a hit canvas it redraws on the next animation frame, and the editor's
  stage appears after its container's first resize report: e2e presses a point at `landmarkAt`
  (`e2e/editor.spec.ts`), which waits until `stage.getIntersection` finds it there.
- A ResizeObserver first reports after the next layout. A size that children fit themselves to
  is measured in `useLayoutEffect` too (`useFillHeight`), or they lay out twice.
- Base UI menus keep an inert backdrop until closed; tests wait for a menu to close before
  clicking on. zustand selectors must return stable values: select pieces, combine in `useMemo`.
- Safari can clear a site's IndexedDB after 7 days without use; web apps added to the Home Screen
  are exempt. Call `navigator.storage.persist()`, tell iPad users to add the app to the Home
  Screen, and nudge backups.
- Dexie: never edit a `db.version()`; add one with `upgrade()`. Blobs live in their own tables.
  `useLiveQuery` keeps the old result while re-running for new arguments: use `useQueryFor`.
- `navigator.share` needs transient user activation: call it straight from a click handler.
- DeviceOrientation Euler angles hit gimbal lock when the device is upright; derive roll and pitch
  from the gravity vector (SPEC §6).
- react-pdf 4.9: images as data URLs, fonts registered first, no `lineHeight` on the page or a
  footer's ancestors (`render` text vanishes); `minPresenceAhead` only works on a sibling.
- iOS Safari: `DeviceOrientationEvent.requestPermission()` works only from a user gesture;
  `getUserMedia` needs a secure context.
- jsdom has no `matchMedia`; `src/test/setup.ts` stubs it from `window.innerWidth` (default 1024).
