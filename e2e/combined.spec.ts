import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { extractText, getDocumentProxy } from 'unpdf'
import { confirmEveryLandmark } from './flows.ts'
import { finishSetup, addPatient } from './helpers.ts'
import { makeJpeg } from './photos.ts'

const views = [
  ['anterior', 'Standing · Front'],
  ['posterior', 'Standing · Back'],
  ['lateral_right', 'Standing · Right side'],
  ['lateral_left', 'Standing · Left side'],
  ['squat_front', 'Squat · Front'],
  ['squat_right', 'Squat · Right side'],
  ['squat_left', 'Squat · Left side'],
  ['sit_right', 'Sitting · Right side'],
  ['sit_left', 'Sitting · Left side'],
] as const

async function start(page: Page) {
  await finishSetup(page)
  await addPatient(page, 'Ravi Kumar')
  await page.getByRole('link', { name: 'New assessment' }).click()
  await expect(page.getByRole('radio', { name: 'Combined' })).toBeChecked()
  await page.getByRole('button', { name: 'Continue to capture' }).click()
}

test('Quick Live covers all three postures on one stream', async ({ page }) => {
  await start(page)
  await page.getByRole('button', { name: 'Start Quick Live' }).click()
  const dialog = page.getByRole('dialog')
  const track = () =>
    dialog
      .getByLabel('Camera preview')
      .evaluate((v) => ((v as HTMLVideoElement).srcObject as MediaStream).getVideoTracks()[0].id)
  await expect(dialog.getByRole('region', { name: 'Live measurements' })).toContainText(
    'Shoulder level',
  )
  const initial = await track()
  for (const [index, [, label]] of views.entries()) {
    await expect(dialog).toContainText(label)
    await expect(dialog).toContainText(`${index + 1} of 9`)
    expect(await track()).toBe(initial)
    await dialog
      .getByRole('button', { name: index === 8 ? 'Capture & finish' : 'Capture & next' })
      .click()
  }
  await expect(dialog).toHaveCount(0)
  await page.getByRole('link', { name: 'Verify landmarks' }).click()
  await expect(page.getByRole('tablist', { name: 'Views' }).getByRole('tab')).toHaveCount(9)
})

test('one batch of photos produces one combined PDF', async ({ page }) => {
  test.setTimeout(90000)
  await start(page)
  const buffer = await makeJpeg(page, 600, 1200)
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Add several photos' }).click()
  await (
    await chooser
  ).setFiles(views.map(([id]) => ({ name: id + '.jpg', mimeType: 'image/jpeg', buffer })).reverse())
  await page.getByRole('button', { name: 'Add 9 photos' }).click()
  await expect(page.getByText('Photo added', { exact: true })).toHaveCount(9)
  await page.getByRole('link', { name: 'Continue to analyse' }).click()
  for (const [, label] of views) await confirmEveryLandmark(page, label)
  await expect(page.getByRole('toolbar').getByText('Saved')).toBeVisible()
  await page.getByRole('link', { name: 'Continue to review' }).click()
  await page.getByRole('button', { name: 'Finalize' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Finalize' }).click()
  await expect(page.getByText('Assessment finalized.')).toBeVisible()
  await page.getByRole('link', { name: 'Report', exact: true }).click()
  await page.getByRole('button', { name: 'Create report' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Download PDF' }).click()
  const bytes = await readFile(await (await download).path())
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(bytes)), {
    mergePages: true,
  })
  const all = text.replace(/\s+/g, ' ')
  for (const [, label] of views) expect(all).toContain(label)
  for (const label of [
    'Combined posture assessment',
    'Shoulder level',
    'Squat · Knee angle',
    'Sitting · Knee angle',
  ])
    expect(all).toContain(label)
})
