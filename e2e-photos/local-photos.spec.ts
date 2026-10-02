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

function dragSummary(): string {
  const file = path.join(OUT, 'drag.json')
  if (!existsSync(file)) return 'Not measured.'
  const { frames, medianMs, p95Ms, maxMs } = JSON.parse(readFileSync(file, 'utf8')) as {
    frames: number
    medianMs: number
    p95Ms: number
    maxMs: number
  }
  const fps = (ms: number) => (ms > 0 ? Math.round(1000 / ms) : 0)
  return `${frames} frames while dragging: median ${medianMs.toFixed(1)} ms (${fps(medianMs)} fps), 95th percentile ${p95Ms.toFixed(1)} ms (${fps(p95Ms)} fps), slowest ${maxMs.toFixed(1)} ms. Target: 50 fps or better.`
}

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
      '## Dragging a landmark (front photo)',
      '',
      dragSummary(),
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

interface KonvaHook {
  stages: {
    container(): HTMLElement
    findOne(selector: string): { getAbsolutePosition(): { x: number; y: number } } | undefined
  }[]
}

/**
 * docs/SPEC.md §9: dragging stays at 50 fps or better on a 2560 px photo. Drags the right
 * acromion across the front photo and records the frame intervals while it moves.
 */
async function measureDrag(page: Page, analyse: string) {
  await page.goto(`${analyse}?view=anterior`)
  await expect(page.getByRole('application', { name: /photo with landmarks$/ })).toBeVisible()
  await page.waitForTimeout(500)
  const start = await page.evaluate(() => {
    const stage = (window as unknown as { __konva?: KonvaHook }).__konva?.stages.at(-1)
    const node = stage?.findOne('#landmark-ACR_R')
    if (!stage || !node) throw new Error('No ACR_R on the canvas')
    const box = stage.container().getBoundingClientRect()
    const p = node.getAbsolutePosition()
    return { x: box.left + p.x, y: box.top + p.y }
  })
  await page.evaluate(() => {
    const frames: number[] = []
    ;(window as unknown as { __frames: number[] }).__frames = frames
    let last = performance.now()
    const tick = (now: number) => {
      frames.push(now - last)
      last = now
      if (frames.length < 2000) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  const before = await page.evaluate(
    () => (window as unknown as { __frames: number[] }).__frames.length,
  )
  for (let i = 1; i <= 120; i++) {
    await page.mouse.move(start.x + Math.sin(i / 10) * 40, start.y + i * 0.5)
    if (i === 60) await page.screenshot({ path: path.join(OUT, 'drag-loupe.png') })
  }
  const frames = await page.evaluate(
    (from) => (window as unknown as { __frames: number[] }).__frames.slice(from),
    before,
  )
  await page.mouse.up()
  const sorted = [...frames].sort((a, b) => a - b)
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0
  writeFileSync(
    path.join(OUT, 'drag.json'),
    JSON.stringify({ frames: frames.length, medianMs: at(0.5), p95Ms: at(0.95), maxMs: at(1) }),
  )
}

const VIEW_LABEL: Record<string, string> = {
  anterior: 'Front',
  posterior: 'Back',
  posterior_feet: 'Heels (close-up)',
  lateral_right: 'Right side',
  lateral_left: 'Left side',
  sit_right: 'Right side',
  sit_left: 'Left side',
}

/**
 * docs/SPEC.md §10, M6: confirms every landmark, finalizes and saves the report PDF to
 * test-results/photos/ for a look at real photos in print. Views switch with the tabs, so each
 * editor saves as it closes.
 */
async function finalizeAndReport(page: Page, run: Run) {
  const toolbar = page.getByRole('toolbar')
  for (const view of Object.keys(run.photos)) {
    const label = (VIEW_LABEL[view] ?? view).replace(/[()]/g, '\\$&')
    const tab = page
      .getByRole('tablist', { name: 'Views' })
      .getByRole('tab', { name: new RegExp(`^${label}`) })
    await tab.click()
    await expect(page.getByRole('application', { name: /photo with landmarks$/ })).toBeVisible()
    const confirmAi = page.getByRole('button', { name: /^Confirm all AI points/ })
    if ((await confirmAi.count()) > 0) await confirmAi.click()
    await page.getByRole('tab', { name: 'Landmarks' }).click()
    const confirm = page
      .getByRole('list', { name: 'Landmarks' })
      .getByRole('button', { name: /^Confirm / })
    while ((await confirm.count()) > 0) await confirm.first().click()
    await expect(tab).toContainText('Complete')
  }
  await expect(toolbar.getByText('Saved')).toBeVisible()
  await page.getByRole('link', { name: 'Review', exact: true }).click()
  await expect(page.getByText('Ready to finalize')).toBeVisible()
  await page.getByRole('button', { name: 'Finalize' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Finalize' }).click()
  await expect(page.getByText('Assessment finalized.')).toBeVisible()
  await page.getByRole('link', { name: 'Report', exact: true }).click()
  await page.getByRole('button', { name: 'Create report' }).click()
  const link = page.getByRole('link', { name: 'Download PDF' })
  await expect(link).toHaveAttribute('href', /^blob:/, { timeout: 60_000 })
  const download = page.waitForEvent('download')
  await link.click()
  await (await download).saveAs(path.join(OUT, `${run.name}-report.pdf`))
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
    for (const view of Object.keys(run.photos)) {
      await page.goto(`${analyse}?view=${view}`)
      const editor = page.getByRole('application', { name: /photo with landmarks$/ })
      await expect(editor.locator('canvas').first()).toBeVisible()
      const row = rows.find((r) => r.view === view)
      if (!row) throw new Error(`no row for ${view}`)
      await page.getByRole('tab', { name: 'Landmarks' }).click()
      const landmarks = page.getByRole('list', { name: 'Landmarks' }).getByRole('listitem')
      await expect(landmarks.first()).toBeVisible()
      row.ai = await landmarks.filter({ hasText: /AI \d+ %/ }).count()
      row.estimated = await landmarks.filter({ hasText: 'Estimated' }).count()
      await page.getByRole('button', { name: 'Tools' }).click()
      await expect(page.getByRole('menu')).toBeVisible()
      const flip = page.getByRole('menuitem', { name: /Flip facing direction/ })
      row.facing =
        (await flip.count()) > 0 ? ((await flip.innerText()).match(/image-\w+/)?.[0] ?? '') : ''
      await page.keyboard.press('Escape')
      await expect(page.getByRole('menu')).toHaveCount(0)
      await page.getByRole('tab', { name: 'Measurements' }).click()
      await page.waitForTimeout(300)
      await page
        .getByRole('tabpanel', { name: /./ })
        .first()
        .screenshot({ path: path.join(OUT, `${run.name}-${view}.png`) })
      save()
      // The done criterion: AI landmarks are visible on the photo. Every heel close-up landmark
      // is estimated by design (docs/SPEC.md §7), so that view has none.
      if (view !== 'posterior_feet') {
        expect.soft(row.ai, `${run.name} ${view} (${row.file}) has AI landmarks`).toBeGreaterThan(0)
      }
    }
    if (run.name === 'standing') {
      await measureDrag(page, analyse)
      await expect(page.getByRole('toolbar').getByText('Saved')).toBeVisible()
    }
    if (run.name === 'standing' || run.name === 'sitting') await finalizeAndReport(page, run)
  })
}

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' })

  // docs/SPEC.md §15: after the first load the app works with the network off, pose detection
  // included (the service worker fetches the runtime and model in the background).
  test('detects a pose with the network off after the first load', async ({ page, context }) => {
    await finishSetup(page)
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
        timeout: 60_000,
      })
      .toBe(true)
    await expect
      .poll(
        () => page.evaluate(async () => (await (await caches.open('pose-assets')).keys()).length),
        { timeout: 180_000 },
      )
      .toBe(3)

    await context.setOffline(true)
    await addPatient(page, 'Offline run')
    await page.getByRole('link', { name: 'New assessment' }).click()
    await page.getByRole('radio', { name: 'Standing' }).click()
    await page.getByRole('button', { name: 'Continue to capture' }).click()
    const card = page.locator('[data-view="anterior"]')
    const chooser = page.waitForEvent('filechooser')
    await card.getByRole('button', { name: 'Upload photo' }).click()
    await (await chooser).setFiles(path.join(FIXTURES, 'anterior.jpg'))
    await expect(
      card
        .getByText('Photo check passed.')
        .or(card.getByRole('list', { name: 'Photo check warnings' })),
    ).toBeVisible({ timeout: 180_000 })
    await expect(page.getByText("Pose detection isn't available")).toHaveCount(0)
    await expect(card.getByText(/couldn't run/)).toHaveCount(0)
  })
})
