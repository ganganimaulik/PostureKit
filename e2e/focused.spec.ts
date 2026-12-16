import { readFile } from 'node:fs/promises'
import { extractText, getDocumentProxy } from 'unpdf'
import { expect, test } from '@playwright/test'
import { finishSetup, addPatient, chooseFile } from './helpers.ts'
import { makeJpeg } from './photos.ts'
import { reviewAndFinalize } from './flows.ts'

test('focused preset warns about both missing side photos and allows finalizing with only the front photo', async ({
  page,
}) => {
  await finishSetup(page)
  await addPatient(page, 'Asha Patel')
  await page.getByRole('link', { name: 'New assessment' }).click()
  await page.getByRole('radio', { name: 'Neck and shoulders' }).click()
  await page.getByRole('button', { name: 'Continue to capture' }).click()
  await expect(page.locator('[data-view]')).toHaveCount(3)
  await expect(page.locator('[data-view="anterior"]')).toBeVisible()
  await expect(page.getByText(/Capture 3 remaining/)).toBeVisible()
  const chooser = page.waitForEvent('filechooser')
  await page.locator('[data-view="anterior"]').getByRole('button', { name: 'Upload photo' }).click()
  await (
    await chooser
  ).setFiles({
    name: 'front.jpg',
    mimeType: 'image/jpeg',
    buffer: await makeJpeg(page, 600, 1200),
  })
  await expect(page.getByText('Photo added', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Continue to analyse' }).click()
  await expect(page.getByRole('tab', { name: /Complete/ })).toBeVisible()
  await page.getByRole('link', { name: 'Continue to review' }).click()
  const warning = page.getByRole('alert').filter({ hasText: 'Selected photos missing' })
  await expect(warning.getByRole('listitem')).toHaveText([
    /Right side.*Craniovertebral angle.*Shoulder angle/,
    /Left side.*Craniovertebral angle.*Shoulder angle/,
  ])
  await expect(warning.getByRole('link', { name: 'Add missing photos' })).toHaveAttribute(
    'href',
    /\/capture$/,
  )
  await page.getByRole('button', { name: 'Finalize' }).click()
  await expect(page.getByText('Assessment finalized.')).toBeVisible()
  await expect(warning).toHaveCount(0)
  await expect(page.getByRole('table').getByText('Head tilt')).toBeVisible()
  await expect(page.getByRole('table').getByText(/Craniovertebral angle/)).toHaveCount(0)
})

test('save a one-measurement clinic template, reuse and finalize it', async ({ page }) => {
  await finishSetup(page)
  await addPatient(page, 'Ravi Patel')
  await page.getByRole('link', { name: 'New assessment' }).click()
  await page.getByRole('button', { name: 'Create custom protocol' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('summary').filter({ hasText: 'Standing · Front' }).click()
  await dialog.getByLabel('Head tilt', { exact: true }).check()
  await dialog.getByLabel('Protocol name').fill('Head check')
  await dialog.getByLabel('Save as clinic template').check()
  await dialog.getByRole('button', { name: 'Save and use' }).click()
  await expect(page.getByRole('radio', { name: 'Head check' })).toBeChecked()
  await page.reload()
  await page.getByRole('radio', { name: 'Head check' }).click()
  await page.getByRole('button', { name: 'Continue to capture' }).click()
  await expect(page.locator('[data-view]')).toHaveCount(1)
  await chooseFile(page, 'Upload photo', {
    name: 'front.jpg',
    mimeType: 'image/jpeg',
    buffer: await makeJpeg(page, 600, 1200),
  })
  await expect(page.getByText('Photo added', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Continue to analyse' }).click()
  await expect(page.getByRole('tablist', { name: 'Views' }).getByRole('tab')).toHaveCount(1)
  await expect(page.getByRole('tablist', { name: 'Views' }).getByRole('tab')).toContainText(
    'Complete',
  )
  await reviewAndFinalize(page)
  await expect(page.getByText(/Head tilt/).first()).toBeVisible()
  await expect(page.getByText(/Shoulder level/)).toHaveCount(0)

  await page.getByRole('link', { name: 'Report', exact: true }).click()
  await page.getByRole('button', { name: 'Create report' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Download PDF' }).click()
  const bytes = await readFile(await (await download).path())
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(bytes)), {
    mergePages: true,
  })
  expect(text).toContain('Head check posture assessment')
  expect(text).toContain('Head tilt')
  expect(text).not.toMatch(/Shoulder level|no photo|Sitting ·/)
})

test('editing and deleting a clinic template preserves the original draft', async ({ page }) => {
  await finishSetup(page)
  await addPatient(page, 'Divya Patel')
  await page.getByRole('link', { name: 'New assessment' }).click()
  await page.getByRole('radio', { name: 'Desk worker' }).click()
  const setup = page.url()
  const customize = page.getByRole('button', { name: 'Customize selection' })
  await customize.click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Protocol name').fill('Workstation')
  await dialog.getByLabel('Save as clinic template').check()
  await dialog.getByRole('button', { name: 'Save and use' }).click()
  await page.getByRole('button', { name: 'Continue to capture' }).click()
  await expect(page.locator('[data-view]')).toHaveCount(2)
  const draft = page.url()
  await page.goto(setup)
  await page.getByRole('radio', { name: 'Workstation' }).click()
  await customize.click()
  await dialog.getByLabel('Protocol name').fill('Desk follow-up')
  await dialog.getByLabel('Standing · Front', { exact: true }).check()
  await dialog.getByRole('button', { name: 'Save and use' }).click()
  await expect(page.getByRole('radio', { name: 'Desk follow-up' })).toBeChecked()
  await customize.click()
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await dialog.getByRole('button', { name: 'Delete template' }).click()
  await expect(dialog).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('radio', { name: 'Combined' })).toBeChecked()
  await expect(page.getByRole('radio', { name: /Workstation|Desk follow-up/ })).toHaveCount(0)
  await page.goto(draft)
  await expect(page.getByRole('heading', { name: 'Workstation assessment' })).toBeVisible()
  await expect(page.locator('[data-view]')).toHaveCount(2)
})
