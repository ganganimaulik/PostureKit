import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { addPatient, finishSetup } from '../e2e/helpers.ts'

// Real MediaPipe on the clinic's own test photos (docs/SPEC.md §13 M3). local-fixtures/ is
// git-ignored, so this is a local check: `npm run test:photos`.

const FIXTURES = path.resolve('local-fixtures')
const OUT = path.resolve('test-results/photos')

interface Run {
  name: string
  protocol: 'Standing' | 'Sitting'
  /** View id → file in local-fixtures/. */
  photos: Record<string, string>
}

const RUNS: Run[] = [
  {
    name: 'standing',
    protocol: 'Standing',
    photos: {
      anterior: 'anterior.jpg',
      posterior: 'posterior.jpg',
      posterior_feet: 'posterior_feet.jpg',
      lateral_right: 'lateral_right.jpg',
      lateral_left: 'lateral_left.jpg',
    },
  },
  {
    name: 'sitting',
    protocol: 'Sitting',
    photos: { sit_right: 'sit_right.jpg', sit_left: 'sit_left.jpg' },
  },
  {
    name: 'hard-standing',
    protocol: 'Standing',
    photos: {
      anterior: 'hard-crossed-legs.jpg',
      lateral_right: 'lateral_right-studio.jpg',
      lateral_left: 'hard-two-people.jpg',
    },
  },
  { name: 'hard-sitting', protocol: 'Sitting', photos: { sit_left: 'hard-landscape-sitting.jpg' } },
]

interface Row {
  run: string
  view: string
  file: string
  totalMs: number
  detectMs: number | null
  backend: string | null
  ai: number
  estimated: number
  facing: string
  warnings: string[]
}

/** Rows per run, written as they come in: a failed run restarts the worker, which loses memory. */
const runFile = (run: string) => path.join(OUT, `run-${run}.json`)

const consoleLines: string[] = []

test.skip(!existsSync(FIXTURES), 'local-fixtures/ is missing')

test.beforeAll(() => mkdirSync(OUT, { recursive: true }))

test.afterAll(async ({ browser }) => {
  const rows = RUNS.flatMap((run): Row[] =>
    existsSync(runFile(run.name)) ? JSON.parse(readFileSync(runFile(run.name), 'utf8')) : [],
  )
  const table = [
    '| Run | View | File | Delegate | Detect | Total | AI | Est. | Facing | Warnings |',
    '| --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- | --- |',
    ...rows.map(
      (r) =>
        `| ${[
          r.run,
          r.view,
          r.file,
          r.backend ?? '—',
          r.detectMs === null ? '—' : `${Math.round(r.detectMs)} ms`,
          `${Math.round(r.totalMs)} ms`,
          r.ai,
          r.estimated,
          r.facing || '—',
          r.warnings.join('<br>') || 'passed',
        ].join(' | ')} |`,
    ),
  ]
  const runtime = consoleLines.filter((line) => /delegate|xnnpack/i.test(line))
  writeFileSync(
    path.join(OUT, 'summary.md'),
    [
      '# Local photo run',
      '',
      `${new Date().toISOString()} · Chromium ${browser.version()}`,
      '',
      'Detect is the pose model alone; Total runs from choosing the file to the saved result, so',
      'the first photo also includes loading the model. Each run starts with a fresh browser',
      'profile, so it shows the device being measured: the CPU first, then the GPU from the',
      'third photo, then the faster of the two (src/pose/delegates.ts).',
      '',
      ...table,
      '',
      '## Runtime messages',
      '',
      ...(runtime.length > 0 ? [...new Set(runtime)].map((line) => `- ${line}`) : ['- none']),
      '',
    ].join('\n'),
  )
  for (const file of readdirSync(OUT)) {
    if (file.startsWith('run-') && !RUNS.some((run) => runFile(run.name).endsWith(file))) {
      rmSync(path.join(OUT, file))
    }
  }
})

interface Detection {
  ms: number
  backend: string | null
}

/** The `pose-detect <view>` measures recorded by the capture pipeline. */
async function detections(page: Page): Promise<Record<string, Detection>> {
  return page.evaluate(() =>
    Object.fromEntries(
      performance
        .getEntriesByType('measure')
        .filter((entry) => entry.name.startsWith('pose-detect '))
        .map((entry) => {
          const detail = (entry as PerformanceMeasure).detail as { backend?: string } | null
          return [
            entry.name.slice('pose-detect '.length),
            { ms: entry.duration, backend: detail?.backend ?? null },
          ]
        }),
    ),
  )
}

for (const run of RUNS) {
  test(`${run.name}: ${Object.values(run.photos).join(', ')}`, async ({ page }) => {
    page.on('console', (message) => consoleLines.push(`[${message.type()}] ${message.text()}`))
    const rows: Row[] = []
    const save = () => writeFileSync(runFile(run.name), JSON.stringify(rows, null, 2))
    save()
    await finishSetup(page)
    await addPatient(page, `Photo run ${run.name}`)
    await page.getByRole('link', { name: 'New assessment' }).click()
    await page.getByRole('radio', { name: run.protocol }).click()
    await page.getByRole('button', { name: 'Continue to capture' }).click()
    await expect(
      page.getByRole('heading', { level: 1, name: `${run.protocol} assessment` }),
    ).toBeVisible()

    for (const [view, file] of Object.entries(run.photos)) {
      const card = page.locator(`[data-view="${view}"]`)
      const started = Date.now()
      const chooser = page.waitForEvent('filechooser')
      await card.getByRole('button', { name: 'Upload photo' }).click()
      await (await chooser).setFiles(path.join(FIXTURES, file))
      const done = card
        .getByText('Photo check passed.')
        .or(card.getByRole('list', { name: 'Photo check warnings' }))
      await expect(done).toBeVisible({ timeout: 180_000 })
      const warnings = await card.getByRole('listitem').allInnerTexts()
      const detection = (await detections(page))[view]
      rows.push({
        run: run.name,
        view,
        file,
        totalMs: Date.now() - started,
        detectMs: detection?.ms ?? null,
        backend: detection?.backend ?? null,
        ai: 0,
        estimated: 0,
        facing: '',
        warnings: warnings.map((w) => w.replace(/^Warning:\s*/, '').trim()),
      })
      save()
    }
    await page.screenshot({ path: path.join(OUT, `${run.name}-capture.png`), fullPage: true })

    await page.getByRole('link', { name: 'Continue to analyse' }).click()
    await page.waitForURL(/\/analyse$/)
    const analyse = page.url()
    const overlay = page.getByTestId('landmark-overlay')
    for (const view of Object.keys(run.photos)) {
      await page.goto(`${analyse}?view=${view}`)
      await expect(overlay).toBeVisible()
      const photo = page.getByRole('img', { name: /photo with landmarks$/ })
      await photo.evaluate((img: HTMLImageElement) => img.decode())
      const row = rows.find((r) => r.view === view)
      if (!row) throw new Error(`no row for ${view}`)
      row.ai = await overlay.locator('[data-kind="ai"]').count()
      row.estimated = await overlay.locator('[data-kind="estimated"]').count()
      row.facing = (await page.getByText(/^Patient faces image-/).allInnerTexts())[0] ?? ''
      await page
        .getByRole('tabpanel')
        .screenshot({ path: path.join(OUT, `${run.name}-${view}.png`) })
      save()
      // The done criterion: AI landmarks are visible on the photo. Every heel close-up landmark
      // is estimated by design (docs/SPEC.md §7), so that view has none.
      if (view !== 'posterior_feet') {
        expect.soft(row.ai, `${run.name} ${view} (${row.file}) has AI landmarks`).toBeGreaterThan(0)
      }
    }
  })
}
