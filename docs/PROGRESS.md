# Progress

Milestones from `docs/SPEC.md` §13, one per session. Check items off as they land.

## M0 Scaffold

- [x] create-vite 9.2.1 `react-ts` scaffold, npm, Node 24 (`.nvmrc`, `engines`)
- [x] TypeScript 6.0 strict (+ `noUncheckedIndexedAccess`), `@/` alias, DOM-free `tsconfig.core.json`
- [x] Tailwind v4 (`@tailwindcss/vite`), shadcn/ui (Base UI, base-nova), lucide-react, sonner
- [x] React Router 8 data mode: app shell layout, sidebar, placeholder pages, lazy wizard route,
      route error boundaries, 404, hydrate fallback
- [x] Responsive shell: expanded sidebar ≥ 1280 px, icon rail 768–1279 px, sheet < 768 px
- [x] oxlint (template config + jsx-a11y, vitest, import restrictions for `src/core` and Dexie)
- [x] Prettier (check runs in `npm run lint`)
- [x] Vitest 5 (projects `core`/node and `app`/jsdom), Testing Library, fake-indexeddb
- [x] Playwright (desktop, tablet, phone) against an e2e-mode build
- [x] `npm run check` = typecheck + lint + unit tests
- [x] GitHub Actions CI: check, build (model cached), e2e
- [x] `src/config.ts` (APP_NAME, ALGORITHM_VERSION `posture-2026.10`, FEATURES.poseEstimator)
- [x] `scripts/fetch-models.mjs` (WASM copy, verified model download, `src/pose/assets.ts`)
- [x] `vercel.json` SPA rewrite + immutable caching for `/assets`, `/mediapipe`, `/models`
- [x] Docs: SPEC.md (verbatim), CLAUDE.md, PROGRESS.md, DECISIONS.md
- [x] Done: app shell renders (checked at desktop, tablet and phone sizes), model fetched and
      verified, check + build + e2e pass locally and in CI

Baseline: initial JS 514 kB minified / 165 kB gzipped (react-dom, react-router, Base UI);
budget is 300 kB gzipped (SPEC §11).

## M1 Core engine

- [x] Geometry: level frame (roll correction), levelDiff, signedAngle, interior, vertical
      reference, scale from two points or patient height
- [x] Protocol registries: views and landmarks (id, label, required/optional, palpation hint)
- [x] AI keypoint mapping, estimators (§8.1 constants in `protocols/constants.ts`), default
      templates, facing direction, initial landmarks, view review and finalize checks
- [x] Every §8.2 and §8.4 measurement with the id/sides scheme (§3): 24 standing definitions
      (35 result keys), 10 sitting (20 result keys), with direction words and appendix text
- [x] Defaults with `sourceNote` and `validated`; evaluation (per-cell precedence, sex-specific
      over `any`, abs for symmetric measures, rated on the displayed value, unrated)
- [x] Observations generator (head to foot); improvement rules (1° / 0.5 cm unchanged);
      right-vs-left pairs
- [x] Golden tests (§8.6, all 10) and property tests (rotation, mirroring)
- [x] ≥ 90 % coverage of `src/core`, enforced in `npm run check` (99 % statements, 97 %
      branches, 100 % functions and lines at M1)

## M2 Data, patients and settings

- [x] Dexie schema v1 and repositories (all access behind `src/data`; live-query hooks)
- [x] `navigator.storage.persist()` on first launch; storage status and backup reminder banner
- [x] First-run clinic setup (skippable; shell redirects until done)
- [x] Patient CRUD (zod form, generated editable unique code) with cascade delete
      (type-to-confirm with the patient code)
- [x] Settings: Clinic (details and logo); Data (usage, persistence, last backup, export,
      import with replace or merge, delete all with DELETE)
- [x] Backup export/import with fflate (manifest, validation, upgrades, merge rules),
      QuotaExceededError handling
- [x] Repository tests + backup round-trip test (fake-indexeddb, Blobs included)
- [x] Playwright: create → edit → delete patient; export → delete all → import restores
      (desktop, tablet, phone)

Initial JS at M2: 203 kB gzipped (budget 300).

## M3 Capture and AI

- [x] PoseEstimator interface, MediaPipe (heavy, IMAGE mode, lazy, single instance; delegate
      measured per device, see the M3 follow-up in DECISIONS), fake estimator with fixtures
- [x] Post-processing (L/R sanity, near side, facing, mapping, templates, re-run merge) and the
      post-capture check, with unit tests
- [x] Image normalisation (EXIF, ≤ 2560 px, JPEG 0.9; HEIC message)
- [x] Capture screen: camera + picker, rotate 90°, silhouette guide, timer, tilt indicator, upload
      (drag and drop, several at once), post-capture check, retake, exclude view with reason
- [x] Assessment wizard routes (setup, capture, analyse; review/report placeholders), draft
      creation and resume; read-only landmark overlay with Re-run AI
- [x] Real photos in `local-fixtures/` produce a draft with AI landmarks (`npm run test:photos`:
      11 photos, AI landmarks on every view except the heel close-up, which uses the template by
      design); e2e with the fake estimator (44 tests across desktop, tablet, phone)

Detection at M3 (M2 Pro): CPU 0.22 s for the first photo, then 0.11 s; GPU 40 ms once warm. Initial JS:
216 kB gzipped (budget 300); MediaPipe loads as a separate 45 kB chunk plus WASM and model.

## M4 Editor

- [x] Konva stage (image, overlay, points layers), zoom/pan (wheel, pinch, buttons, fit, drag,
      space + drag), constant-size points with 44 px targets, 3× loupe
- [x] Drag, keyboard (Tab, arrows, Enter, Delete), confirm rules, guided placement
- [x] Overlays (grid, draggable plumb line, segments and arcs with value labels, level
      references); scale (two points, patient height), vertical reference, flip facing tools
- [x] Live measurements panel (side panel; bottom sheet on portrait tablets); undo/redo
      (50 steps); 1 s autosave with indicator; read-only on phones
- [x] Editor-store tests (undo/redo, confirm rules) and drawing tests; e2e for keyboard editing,
      dragging, tools, guided placement, optional landmarks and the phone view
- [ ] Manual checklist on desktop and iPad (the user)

Drag at M4: 60 fps on a 1707 × 2560 photo (M2 Pro). Initial JS: 220 kB gzipped; the editor
loads with the analyse step (126 kB gzipped).

## M5 Review and history

- [x] Review step (results grouped head to foot, R vs L table, status chips, editable
      observations, clinician notes)
- [x] Finalize (all required landmarks confirmed; results snapshot + algorithmVersion); reopen
      with confirmation; finalized assessments read-only (UI and repositories)
- [x] Reference-range settings (per measurement and sex, reset, source note, placeholder badge,
      validation)
- [x] Dashboard (drafts with progress and the next step, recent finalized, new assessment);
      patient timeline and trend chart
- [x] Repository, results, progress and trend tests; e2e for review → finalize → read-only →
      dashboard → trends → reopen, and for editing reference ranges

## M6 Reports and compare

- [x] Standing and sitting PDFs (fonts with glyph coverage test, annotated images, tables, footer)
- [x] Compare screen and comparison PDF
- [x] Download, preview, share (fresh user tap)
- [x] Stored PDFs: one per assessment and per comparison pair, regenerate, delete; reopen clears
      them
- [x] PDF text tests (footer on every page, symbols), report component tests; e2e for create →
      download → regenerate → delete → reopen, and for compare → comparison PDF

## M7 Hardening

- [x] PWA: installable, precache shell (exclude mediapipe/models), CacheFirst runtime route,
      update prompt, offline after first load (pose runtime and model fetched in the background)
- [x] Accessibility pass (WCAG 2.1 AA forms and navigation, keyboard editor): axe on every screen
- [x] Performance budget (initial JS < 300 kB gzipped, checked on every build; inference < 3 s)
- [x] Empty, loading and error states (including storage quota and blocked storage)
- [x] README (local setup, tests, Vercel deploy, using it in a clinic)
- [x] E2E happy paths for both protocols in CI, plus offline and accessibility specs
- [x] Deployed: https://posturekit.vercel.app (Vercel; every push to `main` deploys)

## 2026-12-16 · Reference ranges

- [x] [Reviewed all 39 measurements](REFERENCE_RANGES.md), added linked evidence to Settings,
      removed placeholder ratings and tested the new thresholds and clinic fallback.
