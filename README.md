# PostureKit

Photo-based standing, sitting and squat posture assessment for clinics, in the browser. On-device pose
detection places the landmarks, the clinician checks and corrects them, and PostureKit calculates
angles and plumb-line deviations against reference values and produces a PDF report. There is no
backend: all data stays in the browser (IndexedDB) on one device, and backups are zip files.

- Standing (front, back, both sides, optional heel close-up), sitting (both sides) and squat (front and both sides) protocols
- Capture with the camera or upload, with a level guide and photo checks
- Combined assessment by default, with individual protocols available. Capture four standing, three squat and two sitting views in one Quick Live session or upload them together. Review the landmarks and finalize once for a single PDF.
- Landmark editor with live measurements, undo, loupe and keyboard control
- Review, finalize, trends per patient, and comparison of two assessments
- PDF reports with annotated photos, shared straight from the device
- Installable, and works offline after the first load

Status: [docs/PROGRESS.md](docs/PROGRESS.md). Decisions and deviations from the spec:
[docs/DECISIONS.md](docs/DECISIONS.md).

## Dynamic movement analysis

Open a patient and choose **Dynamic movement → Record squat** or **Upload video**. For an
existing video, select a file your browser can play and seek through. Preview the movement,
set the start and end in seconds or use the playhead, then choose **Analyse video**. Select
0.5 to 30 seconds from any part of the file. Processing stays on this device. Only the sampled
frames of the selected clip are saved, without audio or the original file.

For both camera and upload, select the side closest to the
camera. Keep one person in view from shoulder to feet and pause upright before and after each
squat. Each recording is a separate visit, saved locally and included in backups. The camera
captures up to 30 seconds of silent JPEG frames at a target of 15 fps. Pose estimation runs
after capture.

Select a repetition or key frame to jump to it. Review the hip and knee interior angles at
normal speed, half speed or quarter speed. The comparison chart scales each repetition to
its own duration. The table retains elapsed times in seconds. Use the same side and camera
position across visits for easier comparison.

Phase detection uses a three-frame median of the knee angle. It looks for a return to
standing (155°) after a bend to 130° or less, with at least 0.5 seconds between standing
frames. A tracking gap over 350 ms resets detection. These thresholds are heuristics for
segmenting motion. Shallow or fast repetitions may be missed. Check the overlay and tracking
gaps before using the estimates. Movement recordings are separate from photo assessments
and their PDF reports.

## Focused assessments

In **New assessment → Focused protocols**, choose Neck and shoulders, Desk worker, Lower-limb
alignment, Standing symmetry or Squat mechanics. Each lists its photo and measurement counts.
These presets are editable starting points for the workflow, not validated clinical protocols.

Use **Create custom protocol** to start empty or **Customize selection** to adapt a preset.
Check a view to include all its measurements or expand it to select individual measurements
and sides. Selected screen and pelvic markers require manual placement. Distances marked
**needs scale** require calibration.

You can finalize with one or more selected photos once you place the required landmarks on
each included photo. If you skip a selected view, including a heel close-up, Review lists the
missing photos and the measurements that will be omitted from the saved results. You can
return to Capture to add photos or finalize with the photos you have.

Use the selection once or name it and check **Save as clinic template**. Select a clinic
template and choose **Customize selection** to update or delete it. Templates are local to this
browser and included with clinic settings in a full backup. Each assessment keeps its own
selection, locked after capture or exclusion. Focused assessments can be compared when they
use the same measurements and sides.

## Local setup

Requires Node 24 (see `.nvmrc`) and npm 11.

```bash
nvm use
npm install
npm run dev
```

`npm run dev` first copies the MediaPipe WASM runtime into `public/mediapipe/<version>/` and
downloads the pose model (about 30 MB) into `public/models/`. Both folders are git-ignored.
Offline, it warns and continues; pose detection then falls back to template landmarks.

To try the camera on an iPad or phone, run `npm run dev:lan` and open the `https://` network URL
it prints (a self-signed certificate: accept the warning). Cameras need a secure context.

## Scripts

| Script                              | Purpose                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------- |
| `npm run dev` / `npm run dev:lan`   | Dev server on http://localhost:5173, or over https on the local network         |
| `npm run build` / `npm run preview` | Production build into `dist/` (checks the 300 kB initial-JS budget) and preview |
| `npm run check`                     | Typecheck, lint (oxlint + Prettier) and unit tests with coverage                |
| `npm test`                          | Unit tests only (Vitest)                                                        |
| `npm run test:e2e`                  | End-to-end tests on desktop, tablet and phone sizes (Playwright)                |
| `npm run test:photos`               | Local only: real pose detection on your photos in `local-fixtures/`             |
| `npm run format`                    | Format with Prettier                                                            |

## Tests

- **Unit** (`npm run check`): measurement formulas against golden values, properties of the
  geometry, the data layer on fake-indexeddb, components, and the PDFs rendered and read back.
  `src/core` needs at least 90 % coverage.
- **End to end** (`npm run test:e2e`): run `npx playwright install chromium` once. It builds the
  app with a fake pose estimator (`--mode e2e`) and tests every screen at desktop, tablet (iPad
  portrait) and phone sizes, including both protocols to their PDFs, offline use and an
  accessibility scan (axe, WCAG 2.1 AA).
- **Real photos** (`npm run test:photos`): put photos in `local-fixtures/` (git-ignored; see
  `e2e-photos/local-photos.spec.ts` for the file names). It runs real MediaPipe, measures
  detection time and dragging, and saves screenshots and sample reports in
  `test-results/photos/`. `npm run test:e2e` clears `test-results/`, so run it afterwards.

CI (GitHub Actions) runs the check, the production build and the end-to-end tests on every push.

## Deploy

Production is https://posturekit.vercel.app. The Vercel project is connected to this GitHub
repository: every push to `main` deploys to production, and other branches get preview
deployments. Vercel doesn't wait for CI, so push to `main` only once the checks pass.

To deploy from your machine instead, with the [Vercel CLI](https://vercel.com/docs/cli):

```bash
vercel link
vercel deploy --prod
```

`vercel link` connects the folder to a Vercel project once (it writes `.vercel/`, which is
git-ignored). `vercel deploy` makes a preview deployment; `--prod` updates production.
`vercel.json` sets the build: `npm run build` (which downloads the pose model, so it needs
network access) into `dist/`; Node 24 comes from `engines` in `package.json`.

- `.vercelignore` uploads only what the build needs, so `local-fixtures/` and test output never
  leave your machine.
- `vercel.json` sends every app route to `index.html`, caches the hashed assets, the WASM runtime
  and the model for a year (their paths are versioned), and sets basic security headers.

Any static host works the same way: serve `dist/` over HTTPS, fall back to `index.html` for app
routes, and serve `/assets/`, `/mediapipe/` and `/models/` with long-lived cache headers.

## Using it in a clinic

- **iPad and iPhone:** open the site in Safari, tap Share, then Add to Home Screen, and use it
  from there. Safari can clear a website's data after 7 days without a visit; apps on the Home
  Screen are exempt.
- **Android and desktop Chrome or Edge:** use Install app from the address bar or the menu.
- **Offline:** after the first visit the app, its routes and the report fonts are cached, and the
  pose model (about 40 MB with its runtime) downloads in the background. Then everything works
  without a network. A banner offers new versions; they never reload the app on their own.
- **Backups:** everything lives in this browser on this device. Export a backup regularly from
  Settings → Data (a zip with every patient, assessment, photo and report) and keep it safe.
  Import restores it on any device, either replacing everything or merging.
- **Storage:** the app warns when the browser's storage is almost full. Delete stored reports
  (they can be made again) or export a backup and remove old data.

Supported browsers: current Chrome and Edge (desktop and Android), Safari on macOS and on iPadOS
or iOS 17 and later, and Firefox on desktop.

## Docs

- [docs/SPEC.md](docs/SPEC.md): product and technical specification
- [docs/PROGRESS.md](docs/PROGRESS.md): milestones
- [docs/DECISIONS.md](docs/DECISIONS.md): decisions and deviations
- [CLAUDE.md](CLAUDE.md): conventions and gotchas for contributors
