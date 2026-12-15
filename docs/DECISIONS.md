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
- **M4: landmarks outside the photo.** When a limb is cut off, MediaPipe still predicts its
  keypoints past the edge (visibility near 0) and the landmark keeps that position, so it isn't
  visible on the overlay. The editor needs a way to bring such points into view.
- **M7: tune the capture check on clinic photos.** The thresholds below were checked on stock
  photos only. If the CPU delegate is slow on older iPads, try the GPU delegate in a worker with a
  background warm-up (see the M3 delegate entry).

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

## 2026-10-01 · M2 product decisions (from the user)

- **Patient code** is generated automatically (next free `P-0001`, `P-0002`, …) and editable. It
  must be unique: no duplicates, enforced by the unique index and checked in the form.
- **Required patient fields:** full name only. Sex, date of birth and height are optional but
  prompted in the form (sex selects sex-specific ranges such as the Q angle; height enables
  "use patient height" scaling).
- **Dates display in Indian format**, e.g. "01 Oct 2026". Storage stays ISO 8601.

## 2026-10-01 · M2

- **Schema exactly as SPEC §4**, typed with Dexie's `EntityTable` (cast pattern, no subclass, so
  class-field semantics can't clobber the tables). `SCHEMA_VERSION = 1` goes into every backup.
  Extra settings fields: `setupDoneAt`, `persistRequestedAt`, `backupReminderDismissedAt`.
- **Patient codes** are stored trimmed, with single spaces, upper-case, so uniqueness ignores case
  ("p-0001" clashes with "P-0001"). The generated code is one above the highest `P-` number in
  use. The repository checks uniqueness inside a transaction, and the unique index backs it up
  (a ConstraintError becomes `DuplicatePatientCodeError`). The new-patient form keeps the first
  code it's offered, so another tab adding a patient doesn't reset it.
- **First run.** The shell route's loader redirects to `/setup` until `setupDoneAt` is set; Skip
  sets it too. Completing or skipping setup calls `navigator.storage.persist()` (first launch,
  from a user gesture) and records it; Settings → Data has a manual request button when storage
  isn't persistent.
- **Backup reminder.** Shown when there's no backup from the last 7 days; dismissing it snoozes it
  for 7 days. "Back up now" in the banner exports straight away.
- **Backup format.** `data.json` replaces every Blob field with `{ file, type }` pointing at its zip
  entry. Images and PDFs are stored uncompressed (already compressed); JSON is deflated. The
  backup's settings row gets `lastBackupAt` = its own `exportedAt`: the file is a backup of that
  data, so a restore doesn't immediately nag. Manifest counts must match the data, and every
  referenced file must be present, or the import is rejected as damaged. Older schema versions
  run through `BACKUP_MIGRATIONS` (none yet); newer ones are rejected.
- **Merge.** Rows whose primary key exists are skipped. The current clinic settings are kept. A
  patient whose code is already used gets the next free `P-` code (reported in the summary). A
  view is skipped if its assessment already has that view (`[assessmentId+view]`). Replace
  clears every table first, in the same transaction.
- **Delete all** clears every table, settings included, and returns to first-run setup.
  Deleting a patient asks for the patient code; deleting everything asks for DELETE.
- **Logo** is resized to at most 600 px and stored as PNG: it keeps transparency, and react-pdf
  can't embed WebP. HEIC and other types get a friendly error.
- **Dates** show as "01 Oct 2026" with fixed English month abbreviations: `Intl` en-IN gives
  "Sept", and browsers differ. Times use `Intl` en-IN ("2:05 pm"). Date-only strings are treated
  as local calendar dates, so they don't shift across time zones.
- **Patient form.** Only the name is required; sex defaults to "Not specified"; date of birth
  1900 to today; height 50–250 cm, stored to 1 decimal; phone allows digits, spaces, +, - and
  brackets.
- **Settings sections** are sub-routes (`/settings/clinic`, `/settings/data`); Reference ranges
  joins in M5.
- **Lazy routes** for setup, the patient form and the settings pages keep zod, react-hook-form and
  fflate out of the initial bundle (initial JS is 203 kB gzipped; budget 300).
- **`createRoutes()` factory.** React Router marks object-form `lazy` entries as loaded by
  mutating them, so each router needs fresh route objects (tests build many routers).
- **Data tests run in a Node Vitest project.** fake-indexeddb can't round-trip jsdom's Blob;
  Node's Blob works. App (jsdom) tests use fake-indexeddb without Blobs.
- **Accessibility.** File inputs are hidden from assistive tech and the tab order; the visible
  "Upload logo" and "Import backup" buttons open them (e2e uses the file chooser like a user).
  Base UI radios are named through `aria-labelledby`. Lint rules for label association and
  role-vs-tag are relaxed for the vendored `components/ui` only.
- **Blob previews** use a `BlobImage` component that sets `src` imperatively and revokes the URL
  on change or unmount. It is StrictMode-safe and avoids setting state in an effect.

## 2026-10-01 · M3

- **CPU delegate first, GPU as the fallback** (SPEC §7 says GPU first; superseded by the M3
  follow-up below: the delegate is now measured on each device). Measured with the heavy
  model on the `local-fixtures/` photos (about 1700 × 2560 px), Chromium 153 on an Apple M2 Pro.
  The GPU delegate takes 6.3 s for the first detection, which compiles its shaders and blocks the
  main thread, then 13–52 ms per photo. The CPU delegate (XNNPACK) takes 0.22 s for the first
  photo, then 0.11 s. SPEC §11 asks for under 3 s, and an assessment runs a handful of photos, so
  the warm-up decides. A warm-up detection at load would move the 6 s freeze to the capture
  screen, and a worker is more machinery than M3 needs. `npm run test:photos` re-measures.
- **Without the model** (offline before it was ever downloaded, or detection throws), the photo
  is still saved, with template landmarks and a "pose model couldn't run" warning. Re-run AI
  fills them in later.
- **Post-capture check** (SPEC §6), warnings only, stored with the view (`captureWarnings`; an
  unindexed optional field, so no schema version):
  - _People_: `numPoses: 2`, warn on a second person, use the largest. Two people standing one
    behind the other come back as a single pose, so no warning can fire for them.
  - _Cut off_: one of nose or ears and one of heels or toes must be visible (≥ 0.5) and inside
    the frame (skipped for the heel close-up).
  - _Visibility_: the view's required landmarks' direct keypoints plus their estimators' inputs
    (near side only for side views) need visibility ≥ 0.5; the message names them.
  - _Body height_ uses every keypoint, visible or not: feet hidden under a desk still count, and
    keypoints predicted past an edge show how far the body overflows. It runs from eye level, so
    it reads 5–10 % of the frame below the top of the head and a patient filling 60–65 % may get
    the "small" hint. Estimating the head top would need an invented anthropometric constant.
  - _Side-on_: shoulder x-distance over torso length (mid-shoulders to mid-hips, along the trunk
    so leaning forward still counts) must be ≤ 0.4. On the fixtures, true profiles measured
    0.07–0.21, slight turns 0.25–0.38, and a clearly three-quarter seated photo 0.48.
  - _Wrong view_: the near side comes from mean visibility (margin 0.2); a side view whose near
    side isn't the expected one asks "Is this the correct view?".
- **Fake estimator** (e2e, unit tests): hand-made normalised keypoints for every view except the
  heel close-up, which returns nobody, like most real heel photos (SPEC §7).
- **Routes.** `/assessments/new?patientId=` holds the setup form; the draft is created on
  "Continue to capture", so an abandoned form leaves nothing behind. `/assessments/:id` redirects
  to `capture`; steps are `setup`, `capture`, `analyse`, then placeholders for `review` (M5) and
  `report` (M6). The setup step edits the details and can delete the draft. The protocol locks
  once any view has a row (photo or exclusion).
- **Exclude** needs a reason in the dialog (two quick picks; the repository still turns a blank
  one into "Excluded"). The photo is kept, and "Include again" restores the view.
- **Several photos at once** ("Add several photos"): views are guessed from file names (view ids
  and words such as front, back, left, right, heel, sit), confirmed per file, then processed one
  at a time so the model loads once.
- **Images.** `createImageBitmap(file, { imageOrientation: 'from-image' })`, falling back to an
  `<img>` decode (which applies EXIF too); longest side ≤ 2560 px; JPEG at 0.9. HEIC is rejected
  with a message (by type or extension). The file inputs accept only JPEG, PNG and WebP, so iOS
  converts HEIC to JPEG when a photo is picked.
- **Camera.** Rear camera by default at an ideal 2560 × 1440, a camera picker once there are
  several (labels appear after permission), rotate 90° for the preview and the captured frame,
  3 s timer. "Take photo" waits for the first video frame. The tilt indicator shows only when the
  rear (`environment`) camera is in use; iOS gets a "Show level" button for the permission
  prompt. Opening the camera clears toasts, which would cover the shutter on tablets and phones.
- **`npm run dev:lan`** serves https with a self-signed certificate on the local network
  (`@vitejs/plugin-basic-ssl`), because `getUserMedia` needs a secure context off localhost.
- **Analyse step** (read-only until M4): one tab per photo with its "to review" count, the
  overlay with the SPEC §9 colours plus a shape per state (AI circle, estimated diamond, confirmed
  ring), a landmark table, and Re-run AI, which replaces unconfirmed landmarks only (SPEC §7).
- **Measuring.** Each detection records a `pose-detect <view>` performance measure.
  `npm run test:photos` (local only, never in CI: the photos are git-ignored) runs real MediaPipe
  on `local-fixtures/` with the real GPU available (`channel: 'chromium'`), and writes a summary
  table and overlay screenshots to `test-results/photos/`.
- **E2E** covers upload, bulk upload, the heel template, exclude and include, the analyse overlay,
  Re-run AI, resume after reload, EXIF orientation (a spliced APP1 segment), HEIC rejection,
  Chromium's fake camera, and the overlay staying on a landscape photo.

## 2026-10-01 · M3 follow-up: delegate measured on each device (user decision)

- **The user asked for the delegate to be measured on each device and chosen automatically.**
  `src/pose/delegates.ts` keeps, per device, a running average (weight 0.3) of each delegate's
  first detection after it starts (the GPU compiles its shaders then) and of later detections.
  CPU is measured first because it starts quickly. GPU is tried from the session's second
  photo, so a session's first photo is never the slow one. Once both are measured, the delegate
  with the shorter expected wait for the session's remaining photos wins, out of the five in the
  largest protocol: a warm delegate costs its later time per photo, a cold one its first time
  and then later times. So a warmed-up GPU finishes a session even when the CPU will start the
  next one.
- Only detections that found a person are timed (without one the landmark model never runs);
  warm-up spent on such a photo is added to the delegate's first timed detection.
- A delegate that fails to start, or fails on first use, is recorded and not tried again; the
  photo is retried on the other one.
- Times live in localStorage (`posturekit.pose-delegates`), not IndexedDB: they describe this
  device, so they must not travel in backups. They reset when the model, the MediaPipe runtime
  or the browser (user agent) changes.
- Measured on the M2 Pro (`npm run test:photos`): the GPU's first detection took 6.3 s the
  first time; once macOS had cached the compiled Metal shaders it took about 0.5 s, then
  40 ms per photo, against 110 ms on the CPU. So this Mac now picks the GPU after its first
  session. The photo run shows which delegate ran each photo.

## 2026-10-01 · M4

- **Measurement drawings live in core.** Each measurement declares an `overlay` (from the
  horizontal, from the vertical, joint, bend, two lines, plumb offset, distance) using its own
  landmark roles. `measurementShapes` works the segments, references and angle arc out in the
  level frame and returns image px, so M6's annotated report images can reuse them. A property
  test checks that every angle measurement's arc sweeps exactly the computed value, with and
  without a roll correction.
- **Editor store** (zustand, one per view): landmarks and calibration with snapshot undo/redo
  (50 steps). A drag shows a live position outside the history and commits one step on drop.
  Arrow-key nudges on one landmark within 1 s are one step. Moves are clamped to the photo. The
  store is kept while the app is open, so undo history survives switching view tabs; it starts
  afresh after a retake or when the stored landmarks change elsewhere.
- **Autosave** writes landmarks and calibration 1 s after the last change, and straight away when
  the view closes or the page is hidden. "Saving…" covers the wait and the write; a failed write
  shows "Couldn't save" and a toast, and the next change tries again.
- **Canvas** (Konva 10, react-konva 19): photo, guides (not listening) and points layers. Sizes
  are screen px divided by the zoom; 44 px hit circles; live positions update once per
  animation frame. A drag that a second finger turns into a pinch is cancelled, so the point
  stays put. Zoom goes from half the fitted size to 8 screen px per image px. The canvas has
  `touch-action: none` so iPad gestures reach the editor rather than the page.
- **Loupe:** a 132 px circle at 3× the current zoom, 56 px above the finger (below it near the
  top edge).
- **Labels:** value labels are pushed outward along their arc's bisector until clear; landmark
  names that would collide are hidden, except the selected one's.
- **Keyboard:** the canvas is a focusable `role="application"`. Tab and Shift+Tab move through the
  landmarks and then leave the editor, so focus is never trapped. Arrows nudge by 1 px (Shift:
  10 px); Enter confirms; Delete or Backspace removes optional landmarks; Escape cancels a tool;
  Space+drag pans; + − 0 zoom; Ctrl/Cmd+Z undoes; Ctrl/Cmd+Shift+Z or Ctrl+Y redoes.
- **Panel beside the canvas when there is room.** SPEC §9 says side panel on desktop and bottom
  sheet on tablet. Landscape tablets (1024 px and wider) get the side panel too, because a
  bottom sheet left the photo about 285 px tall. Portrait tablets and phones get a collapsible
  sheet of up to a third of the area. The editor fills the screen below its top (at least
  420 px). The panel has Measurements and Landmarks tabs; the landmark list makes every action
  available without the canvas.
- **Phones are read-only** (SPEC §5.2: "phone (capture and read-only)"): zoom, pan and the
  overlays, no editing. Finalized assessments are read-only everywhere (SPEC §4).
- **Tools:** scale by two points and a distance in cm, or by the patient's height (standing
  full-body views only, `heightScale` in the view registry; needs the patient's height).
  Vertical reference: two taps along something vertical. Flip facing (side views). Clear scale
  and reset roll are in the same menu. Calibration changes are undoable.
- **Guided placement** steps through the required landmarks that are estimated and unconfirmed,
  or missing. It zooms to 2.5× the fitted size centred on the landmark (or its template
  position), shows the name and palpation hint, and a tap places it (manual, confirmed).
  Skip and Stop are available.
- **Grid** in the level frame through the image centre: every 10 cm when calibrated, otherwise 5 %
  of the image height. **Level references** go through the selected landmark, or the image
  centre. **Plumb line:** anchored by each view's `plumb` landmarks (ankles, heels or the
  lateral malleolus); dragging it sets `plumbOffsetPx`.
- **Overlay toggles** are remembered per device (localStorage). Measurements, landmark labels and
  the plumb line are on by default; the grid and level references are off.
- **Reference ranges** are read through a new read-only repository so the panel can rate values;
  editing them arrives in M5.
- **E2E** finds landmarks on the canvas through `window.__konva`, which only the e2e and photo-run
  builds expose. The photo run now also times a 120-step drag on a real front photo: 60 fps
  (median and 95th percentile 16.7 ms) on the M2 Pro.
- The analyse step uses the editor; M3's read-only SVG overlay was removed.

## 2026-10-01 · M5

- **Finalize stores a snapshot**: for every result key the value, status, the range used (with
  its sex cell and whether it was the clinic's or the default) and any secondary value, plus
  `algorithmVersion`, `finalizedAt`, the observations and the notes. A finalized assessment is
  shown from that snapshot, so later range edits don't change it.
- **Reopen** (after a confirmation, from the assessment header) clears the snapshot,
  `algorithmVersion` and `finalizedAt`, and keeps the observations and notes. A draft never
  carries stale results, and trends leave it out until it is finalized again.
- **Read-only finalized assessments**, in the UI (setup form disabled, capture actions hidden,
  editor read-only, review from the snapshot) and in the repositories, which reject writes with
  `FinalizedError` ("Reopen it to make changes").
- **Observations** follow the generated sentences (SPEC §8.5) until the clinician edits them.
  Edited text stays as written, with "Use generated observations" to go back. Observations and
  notes save 0.8 s after typing stops and when leaving the step; finalize cancels any pending
  save and writes the text itself.
- **Review layout:** a results table per body region (head to foot) with matching fixed
  columns, then right vs left (pairs with at least one value; difference R − L). A missing
  value says why: calibrate, place landmarks, no photo, view excluded, or "Not measured" in a
  snapshot. Blockers link to the step that clears them.
- **Where an assessment opens:** `/assessments/:id` goes to Review once finalized, otherwise to
  Capture. The dashboard's drafts resume where they are: Capture while a required view has no
  photo, Analyse while landmarks need confirming, then Review. "N of M views ready" counts the
  required views plus optional ones that have a photo; excluded views count as ready.
- **Dashboard:** drafts by last change; "Recent assessments" are the last 8 finalized.
- **Trends** use the finalized snapshots: one series per result key, oldest first. Symmetric
  measurements are plotted as sizes, matching how they are rated (SPEC §8.5). The band is the
  normal range stored with the latest point. A table repeats the values for screen readers.
  recharts loads with the chart only (initial JS unchanged). Compare (SPEC §5.4) comes with the
  compare screen in M6.
- **Reference ranges** (Settings): each measurement shows its all-patients range and any men or
  women ranges that are set, with Default, Clinic or Placeholder badges and the source note.
  The edit dialog covers every cell, prefilled from the clinic row or the default, and is
  checked by `rangeProblems` in core: a normal limit is needed, the minimum can't be above the
  maximum, borderline limits need their normal limit and must lie outside it, and symmetric
  measurements can't have negative limits. Reset removes the clinic row (back to the default,
  or unrated for clinic-defined measurements). Ranges apply to drafts; finalized assessments
  keep theirs.

## 2026-10-01 · M6

- **Fonts:** Noto Sans 2.015 (Regular, Bold) with Noto Sans Math 3.000 as a per-character
  fallback through react-pdf's `fontFamily` array, self-hosted in `public/fonts/` (from Google
  Fonts, SIL OFL 1.1, licences alongside). Noto Sans has ° – ± × − · but not ≤ ≥ →.
  `fonts.test.ts` (fontkit) checks every character the reports can print, regular and bold.
- **Hyphenation:** only words of 13 letters or more may break, with react-pdf's own English
  hyphenator ("hyperextension" in a narrow cell); values, units and measurement names stay
  whole.
- **react-pdf line height:** none on the page. react-pdf turns a unitless `lineHeight` into
  points where it is set and children inherit the points, so 14 pt headings overlapped the next
  line, and the footer's page counter (a `render` prop) silently disappeared with the whole
  footer. Noto Sans's own line height is 1.36. The PDF tests now read the text back (unpdf, a
  dev dependency) and check the footer on every page.
- **Page breaks:** each view (photo and table) stays on one page, and section headings stay with
  their content (`minPresenceAhead`, which react-pdf only honours on a sibling of the content).
- **Annotated photos** reuse the editor's shape factory on an offscreen Konva stage, with lines
  and labels 1.35× heavier than on screen, exported at 2× (2000 px at most on the long edge) as
  JPEG at 0.85. Labels show the stored values, so the photo matches the tables.
- **Report contents** follow SPEC §10. Plumb rows move from the per-view tables to "Plumb-line
  deviations", shown only when a view is calibrated. Without a clinic name the header carries
  the title alone. The footer adds the clinic's report footer text when set. The comparison's
  patient block shows "Before → after" dates instead of one assessed date.
- **Stored PDFs:** one per assessment and one per comparison pair (`compareAssessmentId` is the
  earlier assessment); regenerating replaces it. "Delete PDF" frees the space, as the
  storage-full message suggests. Reopening an assessment deletes the reports that show its
  results, so a report never disagrees with its assessment.
- **Preview** is an iframe of the stored PDF instead of `<PDFViewer>` (SPEC §10). PDFViewer is
  the same browser viewer in an iframe, but it renders the document again, photos included, on
  every visit, and could differ from the file that is shared. Browsers without an inline PDF
  viewer (`navigator.pdfViewerEnabled` false, e.g. Chrome on Android) get a note pointing to
  Open, Download and Share instead of an empty frame.
- **Share** builds the `File` when the report loads, so the Share button calls `navigator.share`
  straight from the tap. It only appears when `navigator.canShare({ files })` is true.
- **Compare:** the patient page shows Compare once two finalized assessments of one protocol
  exist, preselecting the latest such assessment and the one before it. The earlier assessment
  is A whatever the order picked. Change is B − A; for left/right (symmetric) measurements it is
  the change in size, as they are rated and judged (SPEC §8.5). Rows with no value in either are
  left out. Both sides come from the finalized snapshots. The screen lives in
  `src/features/compare` (SPEC §3).
- **Live queries:** dexie-react-hooks keeps returning the previous result while a query re-runs
  for new arguments, so the compare page drew its photos from the empty view list it had before
  the assessment ids arrived. The id-keyed hooks now report loading until their own result
  arrives (`useQueryFor` in `src/data/hooks.ts`).
- **Bundle:** react-pdf loads only when a PDF is made (441 kB gzipped, lazy). Initial JS is
  225.8 kB gzipped. Vite's warning about that chunk's size (over 500 kB minified) is expected.
- **Tests:** a Vitest `pdf` project renders both documents in Node with the real fonts. E2E makes,
  downloads, regenerates and deletes a report, checks that reopening clears it, and compares two
  assessments into a comparison PDF. The local photo run also finalizes the real standing and
  sitting photos and saves their reports to `test-results/photos/`.

## 2026-10-02 · Flaky loupe drag test

- **Cause: the editor laid its canvas out twice on opening.** `useFillHeight` set the canvas
  area's height only when its ResizeObserver first reported, which is after the browser's next
  layout. So the stage was first fitted to the area's content height (736 × 736 on the tablet
  project) and re-fitted a frame or two later (736 × 453). "Drag a landmark with the mouse, with
  the loupe" read the right acromion's position in between; the press then landed beside the
  point and panned the photo, so the loupe never appeared. Some runs read before the stage
  existed at all ("No landmark ACR_R on the canvas"). Locally with parallel workers it failed 71
  times in 300 runs, and in 60 of 120 at 4× CPU throttling.
- **Editor fix:** `useFillHeight` also measures in its layout effect, so the area has its final
  height before the first paint and the stage is laid out once. Opening the editor no longer
  flashes a larger photo.
- **Test fix:** `landmarkAt` waits, frame by frame, until Konva's hit canvas has the landmark
  under the point it returns. The stage only appears after its container's first resize
  report, and Konva redraws its hit canvas on the next animation frame. No retries or longer
  timeouts: with both fixes, 500 runs passed (200 of them at 4× CPU throttling).
- **Not changed:** selecting a point changes the context bar's height, so the canvas still
  re-fits by a few px while that point is dragged. The drag survives (Konva keeps the point
  under the pointer), but the photo shifts slightly under the finger.

## 2026-10-02 · M7

- **PWA** (vite-plugin-pwa 1.3, Workbox `generateSW`): installable, with a web app manifest and
  icons. The service worker precaches the app shell, every route chunk (react-pdf included), the
  UI and report fonts, the icons and the manifest: 70 files, 4.7 MB. The pose runtime and model
  are far over the precache limit, so a CacheFirst route (`pose-assets`, versioned paths) caches
  them on first use. That route ignores `Vary`: MediaPipe loads its runtime with a crossorigin
  script, which sends an Origin header, so a `Vary: Origin` response cached by a plain fetch
  never matched offline (found by the photo run's offline test). Nothing else is cached at
  runtime, so patient data stays in IndexedDB; `e2e/offline.spec.ts` checks every cached URL is
  an app file.
- **Offline from the first load** (SPEC §15): the service worker claims the page on first
  install, and 5 s later `src/pose/warm.ts` fetches the runtime files MediaPipe will use on that
  device (SIMD or not) and the model, about 40 MB, unless they are cached or Save-Data is on.
  Without it, detection would only work offline on a device that had already run it.
- **Updates wait for the clinician:** `registerType: 'prompt'`, a banner "A new version of
  PostureKit is ready" with Reload, and an update check every hour while the app stays open. A
  toast says when the app first works offline. The service worker is registered in production
  builds only; Playwright blocks it except in the offline tests.
- **Icons** come from the favicon's glyph (lucide "person-standing", ISC) through
  `scripts/make-icons.mjs`, which renders the SVG with Playwright: 192 and 512 px, a 512 px
  maskable icon with the glyph inside the safe zone, and a 180 px Apple touch icon, plus the
  Apple web-app meta tags for the iPad Home Screen.
- **Accessibility:** `e2e/a11y.spec.ts` runs axe (WCAG 2.1 A and AA) on every screen, empty and
  with data, and on the main dialogs, once animations end (a fading dialog reads as low
  contrast). Toasts are left out: sonner fades the ones stacked behind on purpose. The one real
  failure was the destructive colour: shadcn's red-600 on its own 10 % tint is 3.98:1, so
  `--destructive` is now red-700, 4.5:1 or more wherever it is used. The editor's keyboard
  support (M4) already covers every editing action.
- **Performance budget:** `postbuild` fails a production build whose initial JS (the entry and
  its modulepreloads) is over 300 kB gzipped; it is 227.7 kB. MediaPipe, the editor, recharts
  and react-pdf stay lazy. Inference under 3 s: M3 measured 0.22 s for the first photo on the
  CPU and 0.11 s after it, on an M2 Pro; no mid-range laptop was available to measure.
- **Storage:** a banner warns at 90 % of the browser's quota (on load, when the app comes back
  into view and every 5 minutes) and links to Settings → Data, which now lists the stored PDFs
  and can delete them all; each can be made again from its assessment. A browser that blocks
  IndexedDB (private windows, some privacy settings) gets a plain explanation on the error
  screen and in toasts instead of a Dexie error.
- **Both protocols end to end in CI:** `e2e/standing.spec.ts` takes the standing protocol from
  five photos (the heel close-up has no fake pose, so its landmarks all come from the template)
  through finalize to the PDF, and reads the PDF's text back. The review and report specs already
  covered sitting.
- **Deploy:** Vercel, through the CLI. `.vercelignore` is an allowlist of build inputs, checked
  with the CLI's own ignore rules: 282 files, 2.9 MB, nothing from `local-fixtures/` or test
  output. `vercel.json`'s SPA rewrite now leaves `/assets/`, `/mediapipe/`, `/models/` and
  `/fonts/` alone, so a missing file is a 404 rather than `index.html`, and it adds nosniff,
  no-referrer and `X-Frame-Options: DENY`.
- **Production:** https://posturekit.vercel.app (Vercel project `posturekit`), deployed with
  `vercel deploy --prod`. The project was created on its own and then linked, because the CLI
  connects the GitHub repository for automatic deploys when it creates a project while linking
  (and doesn't ask an agent). So pushes to `main` didn't deploy (changed below, on request). With no framework detected, `vercel.json` pins the Vite preset, `npm run build` and
  `dist/`. Checked live: deep links, the WASM type and year-long caching, the service worker,
  and the pose cache filling in the background.

## 2026-10-02 · Automatic deploys

- **Every push deploys** (requested): the Vercel project is connected to the GitHub repository
  with `vercel git connect`. Pushes to `main` deploy to production and other branches get
  preview deployments. Vercel builds from the repository, so git-ignored files such as
  `local-fixtures/` never reach it, and `.vercelignore` still trims the upload.
- **Vercel doesn't wait for CI.** A push that breaks the typecheck, the build or the JS budget
  fails Vercel's own build and leaves production as it was, but one that only breaks unit or
  e2e tests goes live. Hence the working rule: push to `main` only after `npm run check` and the
  relevant e2e tests pass.

## 2026-10-07 · Phones edit landmarks

- **Phones edit landmarks** (requested; supersedes "Phones are read-only" under M4 and departs
  from SPEC §5.2 "phone (capture and read-only)"): clinicians couldn't confirm points on a
  phone. Only finalized assessments are read-only now.
- **Phone-first editor layout** (< 768 px): the editor is one screen tall under the sticky
  header (`100dvh - 4rem`, at least 32 rem), not sized by `useFillHeight`. The toolbar is one
  row that scrolls sideways, with shorter visible labels (Guided, Confirm AI, icon-only
  Overlays, Tools and Re-run AI); accessible names are unchanged. The context bar (the selected
  point's Confirm and Remove, 44 px tall) sits under the photo, within thumb reach, and drops
  the keyboard hint. The panel sheet takes at most 30 % of the height.
- **sr-only inside a scroll box:** sr-only is `position: absolute`, so the hidden labels escaped
  the toolbar's horizontal scroll and widened the page (mobile browsers then zoom out). The
  toolbar is `relative` to contain them.
- **Phone-first tables:** on phones the review results table has two columns (the reference
  under the name, the status under the value), Right vs left drops its minimum width, and the
  compare table puts before and after in one column and the result under the change. Desktop
  and tablet keep the wide tables. Nothing on any screen scrolls sideways at 412 px.
- **The phone context bar has a fixed height** (6 rem, scrolling inside if a hint is long), so
  the photo doesn't resize and move between taps as the instructions change.
- **Every e2e flow runs on the phone project** too (review, finalize, reports, compare, the
  standing flow, offline, the editor tools); only the desktop/tablet sidebar tests stay
  `@wide`. Phone-only quirk in the specs: measure the photo on each tap, since the page can
  scroll when a menu closes.

## 2026-12-15 · Quick Live Assessment

- Quick Live and Detailed Assessment share a draft. Quick Live suggests missing required
  views in protocol order and accepts any remaining included view. Auto-detect uses raw pose
  landmarks before side correction and waits for one second of agreement. Shoulder and hip
  spacing indicate orientation. Leg position and trunk lean suggest posture. These heuristics
  can confuse sitting with squatting. Select a view manually to override for one photo.
  Auto-detect resumes after a successful capture. A shutter tap or timer saves one still. The camera stays open
  between views. Use the detailed cards for retakes and optional heel photos.
- Live samples reuse the heavy MediaPipe image estimator and one canvas capped at 960 px on
  the long edge. Sampling is capped at eight updates per second, with one sample in flight.
  The shutter still uses the original camera resolution and the existing photo pipeline.
  Preview frames are transient. A saved photo can differ from the preceding live sample.
- Preliminary readings use the existing measurement definitions with visible, in-frame AI points.
  Hide readings for missing or multiple people and conflicting side views. The standard editor,
  confirmation requirements, and final reports are unchanged.

## 2026-12-15 · Standing measurements in Quick Live

- Only standing front, back and side previews opt into extra estimates, including those views
  within Combined. Each estimate carries an amber **Estimated** label. The live panel does
  not modify saved landmarks, report formulas, reference ranges or finalization.
- Recompute the existing anatomical estimates from visible, in-frame keypoints. Template
  points are excluded. CVA and shoulder angle both depend on the same inferred C7.
- The front knee reading is the signed bend of the projected hip–knee–ankle segments.
  Inward knee bend is labelled valgus, outward varus. The back ankle reading is a 2D
  knee–ankle–heel bend. It does not measure the calcaneal axis from a heel close-up.
  Body lean uses the ankle-to-shoulder line relative to image vertical.
- The dashed plumb reference uses the existing foot anchors. Offsets are percentages of
  preview width and vary with framing. Use calibrated photos for distances in centimetres.
- Side pelvic tilt is opt-in. Mark the near ASIS and PSIS with two round magenta dots,
  turn on **Pelvic tilt**, then check that the two rings follow those dots and that facing
  is correct. Colour detection can mistake clothing for markers. If the pair is ambiguous,
  the reading is omitted. Use the editor to place the points manually on a saved photo.
- Synthetic pose and camera tests verify the calculations and interface. The new estimates
  have not been validated for clinical accuracy.

## 2026-12-16 · Evidence review of default ratings

[Reference ranges](REFERENCE_RANGES.md) supersedes the original §8 thresholds for new ratings.
Eight explicit adult screening or workstation targets remain. Leave 31 measures clinic-defined
and link each decision in Settings. Use range language in badges and reports. Keep storage
status codes, clinic precedence and finalized snapshots intact. Bump to `posture-2026.12`.
