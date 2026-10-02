import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { extractText, getDocumentProxy } from 'unpdf'
import { confirmEveryLandmark } from './flows.ts'
import { addPatient, finishSetup } from './helpers.ts'
import { makeJpeg } from './photos.ts'

// docs/SPEC.md §13 M7: the standing protocol end to end, with the fake estimator: five photos
// (the heel close-up included), every landmark confirmed, finalize and the PDF.

const VIEWS = [
  ['anterior', 'Front'],
  ['posterior', 'Back'],
  ['lateral_right', 'Right side'],
  ['lateral_left', 'Left side'],
  ['posterior_feet', 'Heels (close-up)'],
] as const

test('a standing assessment from photos to PDF @wide', async ({ page }) => {
  await finishSetup(page, 'Lakeside Physio')
  await addPatient(page, 'Ravi Kumar')
  await page.getByRole('link', { name: 'New assessment' }).click()
  await page.getByRole('radio', { name: 'Standing' }).click()
  await page.getByRole('button', { name: 'Continue to capture' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Standing assessment' })).toBeVisible()

  const photo = await makeJpeg(page, 600, 1200)
  for (const [view] of VIEWS) {
    const card = page.locator(`[data-view="${view}"]`)
    const chooser = page.waitForEvent('filechooser')
    await card.getByRole('button', { name: 'Upload photo' }).click()
    await (await chooser).setFiles({ name: `${view}.jpg`, mimeType: 'image/jpeg', buffer: photo })
    await expect(card.getByText('Photo added')).toBeVisible()
  }

  await page.getByRole('link', { name: 'Continue to analyse' }).click()
  for (const [, tab] of VIEWS) await confirmEveryLandmark(page, tab)
  await expect(page.getByRole('toolbar').getByText('Saved')).toBeVisible()
  await page.getByRole('link', { name: 'Review', exact: true }).click()
  await expect(page.getByText('Ready to finalize')).toBeVisible()
  await expect(page.getByRole('table', { name: 'Right vs left' })).toBeVisible()
  await page.getByRole('button', { name: 'Finalize' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Finalize' }).click()
  await expect(page.getByText('Assessment finalized.')).toBeVisible()

  await page.getByRole('link', { name: 'Report', exact: true }).click()
  await page.getByRole('button', { name: 'Create report' }).click()
  const link = page.getByRole('link', { name: 'Download PDF' })
  await expect(link).toHaveAttribute('href', /^blob:/, { timeout: 30_000 })
  const download = page.waitForEvent('download')
  await link.click()
  const pdf = await readFile(await (await download).path())
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(pdf)), {
    mergePages: true,
  })
  const all = text.replace(/\s+/g, ' ')
  expect(all).toContain('Standing posture assessment')
  expect(all).toContain('Lakeside Physio')
  expect(all).toContain('Ravi Kumar')
  for (const [, label] of VIEWS) expect(all).toContain(label)
  expect(all).toContain('Right vs left')
  expect(all).toContain('Appendix: measurements')
  expect(all).toMatch(/Page 1 of \d/)
})
