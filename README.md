# PostureKit

Photo-based standing and sitting posture assessment for clinics, in the browser. On-device pose
detection places the landmarks, the clinician checks and corrects them, and PostureKit calculates
angles and plumb-line deviations against reference values and produces a PDF report. There is no
backend: all data stays in the browser (IndexedDB), and backups are zip files.

Status: early development. See [docs/PROGRESS.md](docs/PROGRESS.md).

## Local setup

Requires Node 24 (see `.nvmrc`) and npm.

```bash
nvm use
npm install
npm run dev
```

`npm run dev` first copies the MediaPipe WASM runtime into `public/mediapipe/<version>/` and
downloads the pose model (about 30 MB) into `public/models/`. Both folders are git-ignored.

## Scripts

| Script                              | Purpose                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------ |
| `npm run dev`                       | Dev server on http://localhost:5173                                      |
| `npm run build` / `npm run preview` | Production build into `dist/` and a local preview                        |
| `npm run check`                     | Typecheck, lint (oxlint + Prettier) and unit tests with coverage         |
| `npm run test:e2e`                  | Playwright end-to-end tests (run `npx playwright install chromium` once) |
| `npm run format`                    | Format with Prettier                                                     |

## Docs

- [docs/SPEC.md](docs/SPEC.md): product and technical specification
- [docs/DECISIONS.md](docs/DECISIONS.md): decisions and deviations
- [CLAUDE.md](CLAUDE.md): conventions and gotchas for contributors

Deployment notes (Vercel) are added in milestone M7.
