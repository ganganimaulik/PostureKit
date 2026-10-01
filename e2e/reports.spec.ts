import { readFile } from 'node:fs/promises'
import { expect, test, type Download, type Page } from '@playwright/test'
import { addSittingPhotos, confirmAndFinalize, newSittingAssessment } from './flows.ts'
import { addPatient, finishSetup } from './helpers.ts'

// Reports, the compare screen and the comparison PDF (docs/SPEC.md §5.5, §5.6, §10, M6), with
// the fake estimator. Phones can't confirm landmarks, so these run on the wide layouts.

/** Clicks the download link and checks the file is a PDF of a sensible size. */
async function downloadPdf(page: Page, testInfo: { outputPath(name: string): string }) {
  const download: Promise<Download> = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Download PDF' }).click()
  const file = await download
  const bytes = await readFile(await file.path())
  expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-')
  expect(bytes.length).toBeGreaterThan(20_000)
  await file.saveAs(testInfo.outputPath(file.suggestedFilename()))
  return file.suggestedFilename()
}

test('a finalized assessment makes, downloads, regenerates and deletes its report @wide', async ({
  page,
}, testInfo) => {
  await finishSetup(page, 'Lakeside Physio')
  await addPatient(page, 'Meera Iyer')
  await newSittingAssessment(page)
  await addSittingPhotos(page)

  // A draft has no report yet.
  await page.getByRole('link', { name: 'Report', exact: true }).click()
  await expect(page.getByText('Finalize the assessment first')).toBeVisible()
  await page.getByRole('link', { name: 'Capture', exact: true }).click()
  await confirmAndFinalize(page)

  await page.getByRole('link', { name: 'Report', exact: true }).click()
  await page.getByRole('button', { name: 'Create report' }).click()
  await expect(page.getByText('Report ready.')).toBeVisible({ timeout: 30_000 })
  // Headless Chromium has no PDF viewer, so it gets the note instead of the frame.
  await expect(
    page.getByTitle('Report preview').or(page.getByText("can't show PDFs inside the page")),
  ).toBeVisible()
  expect(await downloadPdf(page, testInfo)).toMatch(/^posturekit-P-\d{4}-\d{4}-\d{2}-\d{2}\.pdf$/)

  // Regenerating replaces the stored file, so the link points at a new one.
  const link = page.getByRole('link', { name: 'Download PDF' })
  const first = await link.getAttribute('href')
  await page.getByRole('button', { name: 'Regenerate' }).click()
  await expect(link).not.toHaveAttribute('href', first ?? '')
  await expect(link).toHaveAttribute('href', /^blob:/)

  await page.getByRole('button', { name: 'Delete PDF' }).click()
  await expect(page.getByText('Report deleted.', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Create report' })).toBeVisible()

  // Reopening clears the report: it is made again after finalizing.
  await page.getByRole('button', { name: 'Create report' }).click()
  await expect(link).toHaveAttribute('href', /^blob:/, { timeout: 30_000 })
  await page.getByRole('link', { name: 'Review', exact: true }).click()
  await page.getByRole('button', { name: 'Reopen' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reopen' }).click()
  await expect(page.getByText('Reopened as a draft.')).toBeVisible()
  await page.getByRole('link', { name: 'Report', exact: true }).click()
  await expect(page.getByText('Finalize the assessment first')).toBeVisible()
})

test('compare two finalized assessments and make the comparison report @wide', async ({
  page,
}, testInfo) => {
  await finishSetup(page)
  await addPatient(page, 'Arjun Rao')
  const patientPage = page.url()
  for (let i = 0; i < 2; i++) {
    // Compare appears once there are two finalized assessments of one protocol.
    await expect(page.getByRole('button', { name: 'Compare' })).toHaveCount(0)
    await newSittingAssessment(page)
    await addSittingPhotos(page)
    await confirmAndFinalize(page)
    await page.goto(patientPage)
  }

  await page.getByRole('button', { name: 'Compare' }).click()
  const dialog = page.getByRole('dialog', { name: 'Compare two assessments' })
  await expect(dialog.getByLabel('Assessment A')).not.toHaveValue(
    await dialog.getByLabel('Assessment B').inputValue(),
  )
  await dialog.getByRole('link', { name: 'Compare' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Compare assessments' })).toBeVisible()
  await expect(page.getByRole('img', { name: /^Right side/ })).toHaveCount(2)
  await expect(page.getByRole('img', { name: /^Left side/ })).toHaveCount(2)
  const table = page.getByRole('table', { name: 'Measurements before and after' })
  await expect(table).toContainText('Craniovertebral angle (CVA) (right)')
  // The same photos twice: nothing changed.
  await expect(table.getByText('Unchanged').first()).toBeVisible()
  await expect(table.getByText(/^(Improved|Worse)$/)).toHaveCount(0)

  await page.getByRole('button', { name: 'Create comparison report' }).click()
  await expect(page.getByText('Comparison report ready.')).toBeVisible({ timeout: 30_000 })
  expect(await downloadPdf(page, testInfo)).toMatch(
    /^posturekit-P-\d{4}-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2}\.pdf$/,
  )
})
