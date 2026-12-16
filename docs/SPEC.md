# Build brief: PostureKit, AI-assisted clinical posture assessment (web app / PWA)

## 0. How to work

- Your first action after I approve the plan: save this entire brief verbatim to `docs/SPEC.md`. Then create `CLAUDE.md` (at most 150 lines: stack, commands, folder map, conventions, and the gotchas in §12), `docs/PROGRESS.md` (the milestone checklist from §13) and `docs/DECISIONS.md` (short dated entries).
- Build one milestone (§13) per session. Finish it completely, run `npm run check` (plus Playwright where relevant), update `docs/PROGRESS.md`, commit as `M<n>: <summary>`, then STOP and give me: what was built, a manual test checklist, known issues, decisions made, and anything you need from me for the next milestone.
- If the spec is ambiguous or a library behaves differently than described, choose the simplest option consistent with the spec, log it in `docs/DECISIONS.md`, and continue. Ask me only for product decisions or anything irreversible.
- Several dependencies are newer than your training data (§12). Before coding against a library, read the installed version's types, README or changelog. Don't guess APIs.
- Never invent clinical formulas or reference values. Implement §8 exactly. Anything missing stays "clinic-defined" and gets a DECISIONS.md entry.
- `src/core` is pure TypeScript (no React, DOM or storage imports) and fully unit-tested. Components never touch Dexie directly; they go through `src/data` repositories.
- Use npm. Never mention GaitON or Auptimo in code, UI copy or reports.

## 1. Product

PostureKit lets physiotherapy, orthopaedic, podiatry and sports clinics run photo-based **standing** (front, back, both sides, plus an optional heel close-up) and **sitting** (both sides) posture assessments in a browser. It replaces the legacy desktop workflow (Windows software, USB camera, stick-on markers, the clinician clicking every marker by hand) with:

camera or uploaded photos → on-device AI landmark detection → clinician verifies and corrects landmarks → automatic angles, plumb line and left/right comparison against reference values → branded, print-ready PDF → patient history and pre/post comparison.

- Single user, no accounts or login: one clinician on one device. There is no backend; all data stays in the browser (IndexedDB), and backups are exported and imported as a zip file.
- Market: India first, English UI. Devices: clinic laptops (webcam or USB camera), iPads and Android tablets, phones.
- MVP success: a clinician completes a standing assessment (capture to PDF) in under 5 minutes and a sitting assessment in under 3.

## 2. Tech stack (fixed; ask before substituting)

| Layer | Choice |
|---|---|
| Runtime | Node 24 LTS (React Router 8 needs Node 22.22 or newer) |
| App | Vite 8 + React 19 + TypeScript strict, single-page app, scaffolded with the create-vite `react-ts` template |
| Routing | React Router 8 in data mode (`createBrowserRouter`, needed for route error boundaries); imports from `react-router` |
| UI | Tailwind CSS v4 (`@tailwindcss/vite`), shadcn/ui, lucide-react, sonner |
| Data | Dexie 4 (IndexedDB) + dexie-react-hooks (`useLiveQuery`). No backend |
| Backup | fflate (zip export and import) |
| State | zustand for the editor (with undo/redo) |
| Forms | react-hook-form + zod v4 |
| Canvas | konva + react-konva |
| Pose AI | `@mediapipe/tasks-vision` 1.x PoseLandmarker in the browser, heavy model, IMAGE mode. WASM and model self-hosted under versioned paths |
| PDF | `@react-pdf/renderer`, generated client-side |
| Charts | recharts (patient trend charts only) |
| PWA | vite-plugin-pwa (Workbox) |
| Tests | Vitest + Testing Library + fake-indexeddb, Playwright |
| Quality | oxlint (template default) + Prettier; TypeScript as pinned by the template (6.0.x); GitHub Actions CI |
| Hosting | Static site on Vercel (SPA rewrite in `vercel.json`) or any static host |

## 3. Architecture

```
src/
  app/            router, layouts, error boundaries
  config.ts       APP_NAME, feature flags, ALGORITHM_VERSION
  core/           PURE TS: geometry/, protocols/ (views, landmarks, AI mapping, estimators, templates),
                  measurements/ (definitions, engine, defaults, evaluation, observations)
  pose/           PoseEstimator interface, mediapipe.ts, fake.ts, postprocess.ts, assets.ts (generated paths)
  data/           db.ts (Dexie schema), repositories, backup.ts (export/import)
  features/       patients/ assessments/ capture/ editor/ review/ compare/ reports/ settings/
  lib/            image utils, helpers
  components/ui/  shadcn
scripts/          fetch-models.mjs, make-fixtures.ts
e2e/              Playwright specs + fixtures (synthetic images, fake keypoints)
public/           mediapipe/<version>/ and models/ (git-ignored, filled by fetch-models)
local-fixtures/   my real test photos (git-ignored)
```

Core types (adapt as needed):

```ts
type Protocol = 'standing' | 'sitting';
type ViewId =
  | 'anterior' | 'posterior' | 'lateral_right' | 'lateral_left' | 'posterior_feet' // standing
  | 'sit_right' | 'sit_left';                                                      // sitting
// lateral_right / sit_right = the patient's RIGHT side faces the camera
// posterior_feet = optional close-up of both lower legs and heels from behind
type LandmarkSource = 'ai' | 'estimated' | 'manual';
interface Landmark {
  id: string;
  x: number; y: number;          // px in the stored image, origin top-left, y down
  source: LandmarkSource;
  confirmed: boolean;
  confidence?: number;
}
interface ViewCalibration {
  rollCorrectionDeg: number;     // default 0
  pxPerCm?: number;
  anteriorSign?: 1 | -1;         // side views only
  plumbOffsetPx?: number;        // clinician drag offset of the plumb line
}
interface RawPose { keypoints: { x: number; y: number; visibility: number }[]; model: string } // 33 points, px
interface PoseEstimator {
  load(): Promise<void>;
  detectImage(src: ImageBitmap | HTMLCanvasElement, opts: { view: ViewId }): Promise<RawPose[]>; // largest person first
  dispose(): void;
}
```

Protocols are data. Each view lists its landmarks (id, label, required or optional, AI keypoint or estimator, one-line palpation hint). Each measurement lists its view, required landmarks, whether it needs calibration, a compute function, a formatter, an improvement rule and a default reference range. Adding a protocol later (squat, gait) must not require editor changes.

Measurement identity: every measurement has a base `id`. Bilateral measurements declare `sides: ['R', 'L']` and produce result keys `${id}_r` and `${id}_l`. For side-view measurements the R value comes from `lateral_right` / `sit_right` and the L value from `lateral_left` / `sit_left`; for front, back and heel views both sides come from the same image. Reference ranges key on the base id; results, trends, comparisons and the right-vs-left table key on the result key.

## 4. Local data model (IndexedDB via Dexie)

```ts
// src/data/db.ts
db.version(1).stores({
  settings: 'id',                                      // one row, id 'app'
  patients: 'id, &patientCode, fullName, updatedAt',
  assessments: 'id, patientId, status, assessedAt',
  views: 'id, assessmentId, &[assessmentId+view]',
  images: 'id',                                        // { id, blob, createdAt }: blobs kept out of listed tables
  referenceRanges: '[measurementId+sex]',
  reports: 'id, assessmentId, createdAt',              // PDF stored as a Blob
});
```

- `settings`: clinicName, logo (Blob), address, phone, email, website, reportFooter, defaultClinicianName, lastBackupAt
- `patients`: id, patientCode (unique), fullName, dob, sex (`male` | `female` | `other` | `unspecified`), heightCm, phone, email, notes, createdAt, updatedAt
- `assessments`: id, patientId, protocol, status (`draft` | `finalized`), assessedAt, clinicianName, complaint, notes, observations, results (snapshot at finalize: value, status and the reference range used for every result key), algorithmVersion, finalizedAt, createdAt, updatedAt
- `views`: id, assessmentId, view, imageId, width, height, landmarks, calibration, poseModel, excludedReason, completed
- `referenceRanges`: measurementId (base id), sex (`any` | `male` | `female`), normalMin, normalMax, borderlineMin, borderlineMax, note
- `reports`: id, assessmentId, compareAssessmentId (optional), pdf (Blob), createdAt

Rules:

- IDs from `crypto.randomUUID()`, timestamps as ISO strings. Store Blobs, never base64 strings.
- Multi-table writes run in one `db.transaction('rw', …)`. Deleting a patient removes their assessments, views, images and reports. A retake replaces the view's image row.
- Finalized assessments are read-only in the UI. "Reopen" (with a confirmation) sets one back to draft.
- Schema changes add a new `db.version(n)` with an `upgrade()`; never edit an existing version.
- On first launch call `navigator.storage.persist()`. Settings → Data shows usage from `navigator.storage.estimate()`, whether storage is persistent, and the last backup date. A dismissible banner says "Your data is stored in this browser only. Export a backup regularly." and reappears when the last backup is more than 7 days old.
- **Export backup** creates `posturekit-backup-YYYY-MM-DD.zip` with fflate: `manifest.json` (app, schemaVersion, exportedAt, counts), `data.json` (every table without blobs), `images/<id>.jpg`, `reports/<id>.pdf`, and the logo. **Import backup** validates the manifest (upgrades older schema versions, rejects newer ones), shows the counts, then either replaces everything or merges (skipping IDs that already exist). **Delete all data** requires typing DELETE.
- Handle `QuotaExceededError`: tell the user storage is full and suggest exporting a backup and deleting old reports.

## 5. Screens and flows

1. **First run**: "Set up your clinic" (name, logo, address, contact, default clinician name) for report headers. Skippable; editable later in Settings.
2. **Shell**: sidebar (Dashboard, Patients, Settings) with the clinic name. Layouts for desktop (1280 px and up), tablet (768–1279 px, the main capture device) and phone (capture and read-only).
3. **Dashboard**: drafts to finish, recent assessments, "New assessment".
4. **Patients**: searchable list; create/edit form (zod); detail page with profile, assessment timeline, a trend chart (pick a measurement), Compare (pick 2 finalized assessments of the same protocol) and Delete patient (type-to-confirm, removes everything for that patient).
5. **New assessment wizard** at `/assessments/:id/<step>`; drafts are resumable:
   1. Setup: patient (pick or create), protocol, date, clinician name, complaint.
   2. Capture: one card per view (standing: anterior, posterior, lateral_right, lateral_left, and the optional posterior_feet close-up; sitting: sit_right, sit_left) with instructions; "Use camera" or "Upload"; retake. Views without photos are skipped automatically. Finalizing requires at least one photo.
   3. Analyse: the editor (§9) per view; view tabs show status (N to review, or complete).
   4. Review: all measurements grouped head to foot; right vs left table; status chips; auto-generated observations (editable); clinician notes and recommendations. **Finalize** requires every required landmark in each included view to be placed. For focused presets and custom selections, when a draft is ready to finalize, Review lists any missing selected photos (including a selected heel close-up) and the measurements unavailable for each. The warning links to Capture and leaves Finalize enabled. A single click stores the `results` snapshot for included photos and `algorithmVersion`.
   5. Report: preview, download, share, regenerate (§10).
6. **Compare**: two finalized assessments side by side per view with overlays; a table of A, B, change, and improved / worse / unchanged; comparison PDF.
7. **Settings**: Clinic (report branding) · Reference ranges (edit per measurement and sex, reset to default, source note, "placeholder" badge) · Data (storage usage, export backup, import backup, delete all data).

## 6. Capture and image pipeline

- **Camera**: `getUserMedia({ video: { facingMode: 'environment', width: { ideal: 2560 }, height: { ideal: 1440 } } })` plus a camera picker for USB webcams. Show a static silhouette and framing guide (no live AI in the MVP). Offer "Rotate 90°" for USB cameras mounted sideways. Recommend portrait framing for standing views (rotate the tablet, phone or camera); it roughly doubles the pixels per cm on the body.
- **Tilt indicator** on touch devices with a rear camera, where `DeviceOrientationEvent` is available (on iOS call `requestPermission()` from a user gesture). Don't read gamma directly; it breaks down when the device is upright. Compute world-up in device coordinates as `up = (-cos(beta)*sin(gamma), sin(beta), cos(beta)*cos(gamma))`, then `roll = atan2(up.x, up.y)` (adjusted by `screen.orientation.angle`) and `pitch = asin(up.z)`. Warn when roll exceeds 2° or pitch exceeds 5°.
- **Capture** draws the current video frame to a canvas at the track's native resolution. Optional 3-second timer.
- **Upload**: JPEG, PNG or WebP; multiple files; drag and drop; assign each file to a view. HEIC gets a friendly error.
- **Normalise every image** before analysis and saving: decode with `createImageBitmap(file, { imageOrientation: 'from-image' })` so EXIF rotation is applied, downscale to at most 2560 px on the long edge, and re-encode as JPEG (quality 0.9) through a canvas. Save the Blob plus width and height. All landmark coordinates refer to this stored image.
- **Post-capture check** with the pose model on the normalised still: exactly one person (warn if two are found); head to feet inside the frame (skip for posterior_feet); required keypoints with visibility ≥ 0.5; body height 60–90 % of the frame; side views actually side-on (shoulder width small relative to torso height). Show pass or warning with a Retake button. Never block.
- **Setup guidance in the UI**. Standing: camera about 1.35 m high and 2.5 m from the patient, level, lens perpendicular to the view plane, portrait framing, plain background or posture grid, fitted clothing, markers optional. Heel close-up: camera at ankle height about 1 m behind the patient, both lower legs and heels filling the frame. Sitting: camera side-on at desk height, whole body and screen in frame.

## 7. Pose detection and landmark initialisation

- MediaPipe: `FilesetResolver.forVisionTasks(WASM_BASE)`, then `PoseLandmarker.createFromOptions(vision, { baseOptions: { modelAssetPath: MODEL_PATH, delegate: 'GPU' }, runningMode: 'IMAGE', numPoses: 2 })`. If GPU initialisation fails, retry with `delegate: 'CPU'`. Lazy-load on the capture and analyse routes, show progress, and keep one instance for the whole app. Use the largest detected person.
- `scripts/fetch-models.mjs` runs from `predev` and `prebuild` and is idempotent. It copies `node_modules/@mediapipe/tasks-vision/wasm` to `public/mediapipe/<installed tasks-vision version>/`, downloads `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task` to `public/models/pose_landmarker_heavy-1.task`, and writes `src/pose/assets.ts` exporting `WASM_BASE` and `MODEL_PATH`. Versioned paths mean a cached old WASM is never served to new JS.
- MediaPipe returns normalised coordinates. Convert to pixels (`x * width`, `y * height`) immediately and never compute angles on normalised values.
- `FakePoseEstimator` (active when `VITE_POSE_ESTIMATOR=fake`, and in unit and e2e tests) returns fixture keypoints for `opts.view`.
- Post-processing in `pose/postprocess.ts`, unit-tested:
  - **Left/right sanity.** MediaPipe's left/right is the subject's anatomical side. In the anterior view the subject's left must be on the image's right (larger x); in the posterior and posterior_feet views it must be on the image's left. If most L/R pairs (shoulders, hips, knees, ankles) violate this, swap every pair.
  - **Near side** (lateral and sitting views). Use the side the view names. If the other side's mean visibility is more than 0.2 higher, use that side instead and warn "Is this the correct view?".
  - **Facing direction.** `anteriorSign = 1` if the patient faces image-right, else `-1`. Derive it from near-side `nose.x - ear.x`, fall back to `foot_index.x - heel.x`, then to the view default (`lateral_right` and `sit_right` give 1, `lateral_left` and `sit_left` give -1). Store it in the calibration; the clinician can flip it.
  - **Mapping.** Landmarks with a direct keypoint get `source: 'ai'` and confidence = visibility. The rest get a rough geometric estimate (§8.1, constants kept in one file) with `source: 'estimated'`. If no person is detected (common for posterior_feet), place every landmark from a default template scaled to the image, all `estimated`, and tell the clinician to place them manually.
  - **Re-run AI** refreshes automatic placements and preserves manual edits. Undo restores the previous placements.

BlazePose keypoint indices: 0 nose · 2 / 5 left / right eye · 3 / 6 left / right eye outer · 7 / 8 ears · 11 / 12 shoulders · 13 / 14 elbows · 15 / 16 wrists · 23 / 24 hips · 25 / 26 knees · 27 / 28 ankles · 29 / 30 heels · 31 / 32 foot index. From 7 upward, odd is left and even is right.

## 8. Protocols, landmarks and measurements

### 8.0 Conventions (every formula uses these)

- Stored points are image pixels (origin top-left, y down). Before computing anything, convert each point to the **level frame**: `p' = rotateCCW((x - cx, cy - y), rollCorrectionDeg)`, where (cx, cy) is the image centre. In the level frame x points image-right and y points up. Directions in §8.1 ("up", "toward the midline", "posterior") are level-frame directions.
- **Vertical reference tool** sets `rollCorrectionDeg`. The clinician draws A→B along something truly vertical (grid line, door frame, plumb string). Take `v = B - A` in y-up coordinates, flip it to point up, and set `rollCorrectionDeg = atan2(v.x, v.y)` in degrees. Default 0.
- `levelDiff(R, L) = atan2(L.y - R.y, abs(L.x - R.x))`. Positive means the subject's left side is higher (right side lower). Display as "2.9° – right side lower".
- `signedAngle(u, w) = atan2(u.x*w.y - u.y*w.x, u.x*w.x + u.y*w.y)`; positive is counter-clockwise from u to w. `interior(a, v, c)` is the unsigned angle between `a - v` and `c - v` (0–180°).
- **Scale tool** sets `pxPerCm` per view: two points a known distance apart in the patient's plane (grid squares, a 50 cm stick, a ruler in the heel close-up). Standing full-body views can also "use patient height" (top of head and floor between the heels, with `heightCm`); sitting and heel views use the two-point method only. Measurements marked (cm) show "Calibrate to measure" until it's set.
- Degrees and cm are shown to 1 decimal. Results are stored with `ALGORITHM_VERSION` (for example `posture-2026.10`); bump it whenever a formula changes.
- Side words in the UI and reports are always the patient's left/right, never the image's.

### 8.1 Standing: landmarks

Estimated landmarks are rough starting points; tune the constants on real photos.

Anterior (patient faces the camera; the patient's right is on the image's left):

| id | landmark | initial source |
|---|---|---|
| EAR_R / EAR_L | ear lobule | ai: 8 / 7 |
| ACR_R / ACR_L | acromion | ai: 12 / 11 (MediaPipe shoulders sit near the joint centre; the clinician moves them onto the acromion) |
| ASIS_R / ASIS_L | anterior superior iliac spine | estimated: hip keypoint 24 / 23 moved up by 10 % of the hip-to-shoulder distance |
| PAT_R / PAT_L | patella centre | ai: 26 / 25 |
| TT_R / TT_L | tibial tuberosity | estimated: PAT + 0.12 * (ankle keypoint - knee keypoint) |
| ANK_R / ANK_L | ankle, midway between the malleoli | ai: 28 / 27 |

Posterior (patient faces away; the patient's left is on the image's left):

| id | landmark | initial source |
|---|---|---|
| C7 | C7 spinous process | estimated: midpoint of the shoulders moved up by 15 % of shoulder width |
| ACR_R / ACR_L | acromion | ai: 12 / 11 |
| PSIS_R / PSIS_L | posterior superior iliac spine | estimated: hip keypoints moved up by 10 % of the hip-to-shoulder distance and 25 % of the way toward the hip midpoint |
| HEEL_R / HEEL_L | back of the heel (for the posterior plumb line) | ai: 30 / 29 |

Posterior heel close-up, `posterior_feet` (optional, recommended; the patient's left is on the image's left):

| id | landmark | initial source |
|---|---|---|
| CALF_R / CALF_L | calf midline 15 cm above ACH_MID | estimated: 15 cm above ACH_MID if calibrated, otherwise up by 35 % of the knee-to-ankle distance (template position if no pose) |
| ACH_MID_R / ACH_MID_L | centre of the Achilles tendon at malleolus height | estimated: heel keypoint's x, ankle keypoint's y (template if no pose) |
| ACH_INS_R / ACH_INS_L | Achilles insertion on the calcaneus | estimated: at the heel's x, halfway from the heel up to the ankle keypoint's height (template if no pose) |
| HEEL_R / HEEL_L | base of the heel | estimated: heel keypoint 30 / 29 (template if no pose) |

Template for posterior_feet when no pose is found: for each leg (left leg at 35 % of image width, right leg at 65 %), CALF, ACH_MID, ACH_INS and HEEL at 20 %, 55 %, 65 % and 85 % of image height.

Lateral right and lateral left (near-side keypoints):

| id | landmark | initial source |
|---|---|---|
| TRAGUS | tragus of the ear | ai: ear 8 / 7 |
| C7 | C7 spinous process | estimated: posterior to the shoulder keypoint by 25 % of the shoulder-to-ear distance, 30 % of the way from shoulder height to ear height |
| HH | midpoint of the humeral head | ai: shoulder 12 / 11 |
| GT | greater trochanter | ai: hip 24 / 23 (approximate) |
| LFE | lateral femoral epicondyle | ai: knee 26 / 25 |
| LM | lateral malleolus | ai: ankle 28 / 27 |
| ASIS_S, PSIS_S | ASIS and PSIS, optional (pelvic tilt) | manual only |

### 8.2 Standing: measurements

Reference sources:

- [P-CVA] Physiopedia, "Craniovertebral angle": CVA below 48–50° is defined as forward head posture.
- [P-Q] Physiopedia, "Q angle": males 12–15°, females 13–18°.
- [GR] ScienceDirect Topics, "Genu recurvatum": more than 10° of knee hyperextension generally indicates pathology; a few degrees can be normal.
- [RCSP] J Am Podiatr Med Assoc 1999;89(5):258: relaxed calcaneal stance position between 3° and 9° valgus in 95 % of healthy adults.
- PLACEHOLDER means no validated default: store `validated: false` and show a placeholder badge in Settings.
- clinic-defined means no default range; the measurement shows "unrated" until the clinic sets one.

| id (sides) | view | landmarks | formula | shows | default range | better |
|---|---|---|---|---|---|---|
| head_tilt | anterior | EAR_R, EAR_L | levelDiff | ° + lower side | normal abs(v) ≤ 2, borderline ≤ 4 (PLACEHOLDER) | lower abs(v) |
| shoulder_level_ant | anterior | ACR_R, ACR_L | levelDiff; also height difference in cm if calibrated | ° + lower side | as head_tilt (PLACEHOLDER) | lower abs(v) |
| pelvic_level_ant | anterior | ASIS_R, ASIS_L | levelDiff | ° + lower side | as head_tilt (PLACEHOLDER) | lower abs(v) |
| trunk_shift_ant | anterior | ASIS_R/L, ACR_R/L | angle from vertical of midASIS→midACR: atan2(dx, dy); +dx is image-right = patient's LEFT | ° + side | normal abs(v) ≤ 2 (PLACEHOLDER) | lower abs(v) |
| q_angle (R, L) | anterior | ASIS, PAT, TT | unsigned angle between (PAT - ASIS) and (TT - PAT) | ° | male 12–15, female 13–18 [P-Q]; other/unspecified 12–18 (union) | toward range |
| shoulder_level_post | posterior | ACR_R, ACR_L | levelDiff | ° + lower side | as head_tilt (PLACEHOLDER) | lower abs(v) |
| pelvic_level_post | posterior | PSIS_R, PSIS_L | levelDiff | ° + lower side | as head_tilt (PLACEHOLDER) | lower abs(v) |
| spinal_alignment | posterior | C7, PSIS_R/L | angle from vertical of midPSIS→C7; +dx is image-right = patient's RIGHT | ° + side | normal abs(v) ≤ 2 (PLACEHOLDER) | lower abs(v) |
| rearfoot (R, L) | posterior_feet | CALF, ACH_MID, ACH_INS, HEEL | θ = signedAngle(ACH_MID - CALF, HEEL - ACH_INS); R = θ, L = -θ; positive = eversion (valgus), negative = inversion (varus) | ° + eversion/inversion | clinic-defined | toward range |
| calcaneal_vertical (R, L) | posterior_feet | ACH_INS, HEEL | as rearfoot, with the downward vertical (0, -1) in place of the leg line | ° + eversion/inversion | normal 3–9 eversion [RCSP]; borderline 0–12 (PLACEHOLDER) | toward range |
| cva (R, L) | lateral | C7, TRAGUS | atan2(TRAGUS.y - C7.y, (TRAGUS.x - C7.x) * anteriorSign) | ° | normal ≥ 50, borderline 48–50, abnormal < 48 [P-CVA] | higher |
| shoulder_angle (R, L) | lateral | C7, HH | atan2(C7.y - HH.y, (HH.x - C7.x) * anteriorSign); smaller = more protracted | ° | clinic-defined | higher |
| knee_sagittal (R, L) | lateral | GT, LFE, LM | magnitude = 180 - interior(GT, LFE, LM); positive if LFE lies posterior to the GT–LM line (hyperextension), negative if anterior (flexion) | ° + hyperextension/flexion | normal -5 to 5; borderline 5 to 10 and -10 to -5; abnormal beyond. Hyperextension side [GR], flexion side PLACEHOLDER | toward range |
| pelvic_tilt (R, L), optional | lateral | ASIS_S, PSIS_S | atan2(PSIS_S.y - ASIS_S.y, abs(ASIS_S.x - PSIS_S.x)); positive = anterior tilt | ° | clinic-defined | toward range |
| plumb_sag_tragus, plumb_sag_hh, plumb_sag_gt, plumb_sag_lfe (R, L), cm | lateral | TRAGUS, HH, GT, LFE; LM | plumb line = vertical through LM.x + plumbOffsetPx; deviation = (P.x - plumbX) * anteriorSign / pxPerCm; positive = anterior | cm anterior/posterior | clinic-defined | lower abs(v) |
| plumb_ant_head, plumb_ant_shoulders, plumb_ant_pelvis, cm | anterior | mid-ears, mid-ACR, mid-ASIS; ANK_R/L | horizontal offset from the vertical through the mid-ankles, / pxPerCm | cm + side | clinic-defined | lower abs(v) |
| plumb_post_c7, plumb_post_shoulders, plumb_post_pelvis, cm | posterior | C7, mid-ACR, mid-PSIS; HEEL_R/L | horizontal offset from the vertical through the mid-heels, / pxPerCm | cm + side | clinic-defined | lower abs(v) |

### 8.3 Sitting: landmarks (sit_right, sit_left; near side)

EYE (outer canthus, ai 6 / 3) · TRAGUS (ai 8 / 7) · C7 (estimated as in the lateral views) · ACR (ai 12 / 11) · ELB (lateral epicondyle, ai 14 / 13) · WRS (ulnar styloid, ai 16 / 15) · GT (ai 24 / 23) · LFE (ai 26 / 25) · LM (ai 28 / 27) · SCR_TOP (top edge of the monitor's display area; manual, optional) · SCR_MID (centre of the display; manual, optional). Pairs are right / left.

### 8.4 Sitting: measurements (all have sides R, L: R from sit_right, L from sit_left)

Reference source [OSHA]: OSHA Computer Workstations eTool. Elbows bent 90–120°; thighs roughly parallel to the floor with knees about hip height and feet slightly forward; reclined sitting has the torso 105–120° from the thighs; monitor 50–100 cm from the eyes, top of the screen at or slightly below eye level, screen centre 15–20° below horizontal eye level.

| id | landmarks | formula | default range | better |
|---|---|---|---|---|
| sit_cva | C7, TRAGUS | as cva | normal ≥ 50, borderline 48–50 [P-CVA] | higher |
| trunk_thigh | ACR, GT, LFE | interior(ACR, GT, LFE) | normal 90–120 [OSHA] | toward range |
| trunk_incline | GT, ACR | atan2((GT.x - ACR.x) * anteriorSign, ACR.y - GT.y); positive = reclined, negative = leaning forward | normal 0–30, borderline -10 to 0 (PLACEHOLDER, OSHA-derived) | toward range |
| thigh_angle | GT, LFE | atan2(GT.y - LFE.y, abs(LFE.x - GT.x)); positive = knee lower than hip | normal -10 to 10 (PLACEHOLDER, OSHA-derived) | lower abs(v) |
| knee_angle | GT, LFE, LM | interior(GT, LFE, LM) | normal 90–120 (PLACEHOLDER, OSHA-derived) | toward range |
| elbow_angle | ACR, ELB, WRS | interior(ACR, ELB, WRS) | normal 90–120 [OSHA] | toward range |
| forearm_angle | ELB, WRS | atan2(WRS.y - ELB.y, abs(WRS.x - ELB.x)); positive = wrist above elbow | normal -10 to 10 (PLACEHOLDER, OSHA-derived) | lower abs(v) |
| viewing_angle | EYE, SCR_MID | atan2(EYE.y - SCR_MID.y, abs(SCR_MID.x - EYE.x)); positive = below eye level | normal 15–20 [OSHA] | toward range |
| screen_top_angle | EYE, SCR_TOP | same formula with SCR_TOP; 0 = eye level, positive = below | normal 0–10 (PLACEHOLDER for "slightly below") | toward range |
| viewing_distance (cm) | EYE, SCR_MID | distance(EYE, SCR_MID) / pxPerCm (2D approximation) | normal 50–100 [OSHA] | toward range |

### 8.5 Evaluation and observations

- Defaults live in `src/core/measurements/defaults.ts` with `sourceNote` and `validated`. Clinic overrides come from `referenceRanges`; a sex-specific row beats `any`. Status is `normal`, `borderline`, `abnormal` or `unrated` (no range, or missing inputs). Symmetric measures compare abs(value).
- Settings shows a banner: "Default reference values come from published literature and guidelines. Review them with your clinical lead before use."
- Observation generator: one sentence per borderline or abnormal result, ordered head to foot. Examples: "Forward head posture (right side view): CVA 42.3° (reference ≥ 50°)." and "Shoulders (front view): right side lower by 2.9°." The clinician edits the text before finalizing.
- Improvement rule for comparisons: `higher` means an increase is better; `lower abs(v)` means a smaller magnitude is better; `toward range` means closer to the normal range is better. A change under 1° (or 0.5 cm) counts as unchanged.

### 8.6 Golden tests (must pass within ±0.01; image 1000 × 2000 px; points in image coordinates; roll 0 unless stated)

1. levelDiff with R=(400,700), L=(600,690) → +2.862 (right side lower)
2. cva with anteriorSign 1, C7=(500,600): TRAGUS=(540,550) → 51.340; TRAGUS=(560,555) → 36.870
3. Facing: nose=(440,560), ear=(460,550) gives anteriorSign -1; then cva with C7=(500,600), TRAGUS=(460,550) → 51.340
4. rearfoot_r with CALF=(700,1700), ACH_MID=(700,1850), ACH_INS=(700,1880), HEEL=(710,1940) → +9.462 (eversion); with HEEL=(690,1940) → -9.462 (inversion). calcaneal_vertical_r with the first set → +9.462
5. rearfoot_l with CALF=(300,1700), ACH_MID=(300,1850), ACH_INS=(300,1880), HEEL=(290,1940) → +9.462 (eversion)
6. knee_sagittal with anteriorSign 1, GT=(500,1000), LM=(500,1800): LFE=(480,1400) → +5.725 (hyperextension); LFE=(520,1400) → -5.725 (flexion). With anteriorSign -1 and LFE=(520,1400) → +5.725
7. q_angle with ASIS=(400,1000), PAT=(460,1400), TT=(460,1460) → 8.531
8. Roll: vertical reference A=(500,1800) to B=(535,800) gives rollCorrectionDeg 2.0045; levelDiff with R=(400,700), L=(600,707) → -2.0045 uncorrected and 0.000 corrected
9. trunk_thigh with ACR=(300,500), GT=(300,1000), LFE=(700,1000) → 90.000; with ACR=(200,520) → 101.768. viewing_angle with EYE=(400,400), SCR_MID=(900,560) → 17.745. elbow_angle with ACR=(350,550), ELB=(350,850), WRS=(650,850) → 90.000
10. shoulder_angle with anteriorSign 1, C7=(500,600), HH=(530,640) → 53.130

Property tests: rotating every point and the vertical reference by the same angle leaves every measurement unchanged; mirroring an image horizontally (labels unchanged) leaves levelDiff and every unsigned angle unchanged.

## 9. Landmark editor (Konva)

- Three layers: image (static), overlays (`listening(false)`), points. Dragging stays at 50 fps or better on a 2560 px image on a mid-range laptop.
- Zoom (wheel, pinch, buttons, fit) and pan (drag the background, space + drag, two fingers). Points keep a constant on-screen size at any zoom, with touch targets of at least 44 px. Marker colours and shapes distinguish AI (blue), estimated (amber) and manual (green) points.
- Drag with mouse, touch or pen, with a 3× magnifier loupe offset from the finger. Keyboard: Tab / Shift+Tab cycles landmarks, arrow keys nudge 1 px (Shift: 10 px) in image space, Delete removes an optional landmark.
- Moving a point sets `source: 'manual'` and `confirmed: true`. AI and estimated landmarks are confirmed automatically at placement. The flag does not indicate clinician review.
- Guided placement: steps through the required landmarks that are estimated or missing, zooms to the region, shows the name and a one-line palpation hint, and places the point on tap.
- Overlay toggles: grid (every 10 cm when calibrated, otherwise every 5 % of image height), plumb line (draggable), measurement segments with angle arcs and value labels, level-frame horizontal and vertical references.
- Tools: Scale, Vertical reference, Flip facing direction (side views).
- Live measurements panel (side panel on desktop, bottom sheet on tablet), updated once per animation frame while dragging: name, value, direction, reference, status chip. Clicking a row highlights its landmarks.
- Undo/redo per view (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, 50 steps). Autosave landmarks and calibration to IndexedDB after 1 s of inactivity, with a "Saving… / Saved" indicator.
- A view is complete when every required landmark is placed.

## 10. PDF reports

- `@react-pdf/renderer` in the browser; A4 portrait. Embed self-hosted TTF fonts that cover every character the reports use (°, ≤, ≥, –, ±, →, ×). Noto Sans on its own lacks ≤ and ≥, so register a second font for symbols (for example Noto Sans Math or DejaVu Sans) and use the installed react-pdf version's font-fallback mechanism, or apply it to those spans. Add a unit test (fontkit) that asserts glyph coverage.
- Annotated images reuse the editor's overlay shape factory on an offscreen Konva stage (detached container), exported at 2× (at most 2000 px on the long edge) and passed to react-pdf as data URLs. Source images come from IndexedDB Blobs via object URLs (revoke them afterwards).
- Standing report: clinic header (logo, name, address, contact) · patient block (name, code, age, sex, height, date, clinician) · summary of findings · per view: annotated image and a table (measurement, value, direction, reference, status shown as colour AND text so it prints in black and white) · right vs left table (R, L, difference) · plumb deviations if calibrated · clinician notes and recommendations · signature line · footer on every page (page x of y, app name, algorithm version, "Photographic 2D measurements to support clinical assessment; not a diagnostic device.") · appendix with a one-line definition of each measurement.
- Sitting report: same structure with the sitting measurements.
- Comparison report: before and after images per view, plus a table of A, B, change, and improved / worse / unchanged.
- Generating a report stores the PDF Blob in `reports`. Download via an object URL. Preview uses `<PDFViewer>`.
- Share: only after the PDF exists, enable a separate "Share" button whose click handler calls `navigator.share({ files: [file] })` when `navigator.canShare({ files: [file] })` is true. It needs a fresh user tap, so never call it after async work. This is how clinicians send reports over WhatsApp from a phone.

## 11. Non-functional

- PWA: installable. Precache the app shell but exclude `mediapipe/**` and `models/**` (`globIgnores`), because the WASM files are far above Workbox's precache size limit; serve those versioned paths with a CacheFirst runtime route. After the first load the whole app works offline. Patient data lives only in IndexedDB, never in Cache Storage. Show an "update available" prompt.
- Performance: initial JS under 300 kB gzipped. MediaPipe, the editor and react-pdf load as lazy route chunks. Inference on a 2560 px photo takes under 3 s on a mid-range laptop.
- Accessibility: WCAG 2.1 AA for forms and navigation; status never shown by colour alone; the editor is keyboard-operable.
- Browsers: current Chrome and Edge (desktop, Android), Safari (macOS, iPadOS/iOS 17+), Firefox desktop.
- Robustness: route error boundaries, toasts for recoverable errors, clear handling of storage-quota errors.
- Code: TypeScript strict, no `any` in `src/core`, feature folders, small components.
- Device testing: the camera needs HTTPS off localhost, so use `@vitejs/plugin-basic-ssl` or a tunnel when testing on tablets and phones over the LAN.

## 12. Gotchas (copy into CLAUDE.md)

- Newer than your training data: Vite 8 (Rolldown-based), React Router 8 (ESM-only, import from `react-router`, middleware on by default), Tailwind v4 (CSS-first config, no `tailwind.config.js` by default), Zod 4, Vitest 5, `@mediapipe/tasks-vision` 1.x, Dexie 4. The create-vite template now ships oxlint and TypeScript 6.0. TypeScript 7 exists, but parts of the ecosystem (typescript-eslint, for example) don't support it yet, so stay on 6.0.x. Check installed versions before coding against them.
- MediaPipe coordinates are normalised; image y points down; MediaPipe "left" is the subject's left, which is on the image's right in a front view.
- The GPU delegate can fail on some devices; fall back to CPU.
- Apply EXIF orientation before detection.
- Konva: scale point radius and stroke width by 1 / stage scale; set `pixelRatio` for crisp exports.
- Safari can clear a site's IndexedDB after 7 days without use; web apps added to the Home Screen are exempt. Call `navigator.storage.persist()`, tell iPad users to add the app to the Home Screen, and nudge backups.
- Dexie: never edit an existing `db.version()`; add a new version with `upgrade()`. Keep Blobs in their own tables so list queries stay fast. Use fake-indexeddb in Vitest.
- `navigator.share` needs transient user activation: call it straight from a click handler.
- DeviceOrientation Euler angles hit gimbal lock when the device is upright; derive roll and pitch from the gravity vector (§6).
- react-pdf: pass images as data URLs, register fonts before rendering, check glyph coverage.
- iOS Safari: `DeviceOrientationEvent.requestPermission()` works only from a user gesture; `getUserMedia` needs a secure context.

## 13. Milestones (one per session; stop after each)

- **M0 Scaffold.** create-vite `react-ts`, TypeScript strict, Tailwind v4, shadcn/ui, router and layouts, oxlint + Prettier, Vitest, Playwright, `npm run check` (typecheck + lint + unit tests), GitHub Actions CI, `src/config.ts`, the docs files, `scripts/fetch-models.mjs`, `vercel.json` SPA rewrite. Done when CI is green, the app shell renders and the model is fetched.
- **M1 Core engine.** Everything in `src/core`: geometry, level frame, protocol registries (landmarks, AI mapping, estimators, templates), every §8 measurement with the id/sides scheme from §3, defaults, evaluation, observations, improvement rules; all golden and property tests; at least 90 % coverage of `src/core`. No UI.
- **M2 Data, patients and settings.** Dexie schema and repositories, persistent-storage request, first-run clinic setup, patient CRUD with cascade delete, Settings (clinic, data: usage, export backup, import backup, delete all). Done when repository tests and a backup round-trip test pass with fake-indexeddb, and Playwright covers create → edit → delete patient and export → delete all → import restores everything.
- **M3 Capture and AI.** PoseEstimator (MediaPipe and fake), post-processing with unit tests, image normalisation, capture screen (camera, rotate, tilt indicator, upload, post-capture check), assessment and view creation, and a read-only landmark overlay to inspect the result. Done when my photos in `local-fixtures/` produce a draft assessment with AI landmarks visible in the overlay, and e2e passes with the fake estimator.
- **M4 Editor.** Everything in §9 with live measurements. Done when editor-store tests (undo/redo, automatic placement) pass and my manual checklist passes on desktop and iPad.
- **M5 Review and history.** Review step, finalize, observations, reference-range settings, dashboard, patient timeline and trends, reopen.
- **M6 Reports and compare.** Standing and sitting PDFs, compare screen and comparison PDF, download, share.
- **M7 Hardening.** PWA and offline, accessibility pass, performance budget, empty/loading/error states (including storage-quota errors), README (local setup, Vercel deploy), e2e happy paths for both protocols in CI.

## 14. Out of scope for the MVP

Accounts and login; multiple clinics or users; any backend, cloud storage or sync between devices; consent records; audit trails; privacy and compliance work (DPDP, HIPAA); face blurring; live AI camera guidance; gait, running, squat, jump and sports modules; video analysis; automatic detection of stick-on markers; LLM-written summaries; billing; native apps; multi-language UI; EMR integrations. Keep all data access behind the `src/data` repositories so a cloud backend can replace Dexie later without touching features.

## 15. Definition of done

- Both protocols work end to end on Chrome desktop, iPad Safari (added to the Home Screen) and Android Chrome.
- Golden, property, unit and e2e tests pass in CI.
- A clinician new to the app completes a standing assessment and its PDF without help.
- After the first load the app works with the network switched off, and a backup export → import restores all data.
