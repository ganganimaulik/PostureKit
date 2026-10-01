import { expect, test } from '@playwright/test'
import { addPatient, chooseFile, finishSetup, TINY_PNG } from './helpers.ts'

test('export → delete all → import restores everything', async ({ page }, testInfo) => {
  // Clinic details with a logo, and two patients.
  await page.goto('/setup')
  await page.getByLabel('Clinic name').fill('Spine Care Pune')
  await chooseFile(page, 'Upload logo', {
    name: 'logo.png',
    mimeType: 'image/png',
    buffer: TINY_PNG,
  })
  await expect(page.getByRole('img', { name: 'Clinic logo' })).toBeVisible()
  await page.getByRole('button', { name: 'Save and continue' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
  await addPatient(page, 'Asha Rao')
  await addPatient(page, 'Vikram Shah')

  // Export
  await page.goto('/settings/data')
  await expect(page.getByText('Last backup: never.')).toBeVisible()
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export backup' }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toMatch(/^posturekit-backup-\d{4}-\d{2}-\d{2}\.zip$/)
  const backupFile = testInfo.outputPath(download.suggestedFilename())
  await download.saveAs(backupFile)
  await expect(page.getByText(/Last backup: \d{2} [A-Z][a-z]{2} \d{4}/)).toBeVisible()

  // Delete all data
  await page.getByRole('button', { name: 'Delete all data' }).click()
  const confirm = page.getByRole('alertdialog')
  await confirm.getByLabel(/to confirm/).fill('DELETE')
  await confirm.getByRole('button', { name: 'Delete all data' }).click()
  await expect(page).toHaveURL('/setup')
  await page.getByRole('button', { name: 'Skip for now' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
  await page.goto('/patients')
  await expect(page.getByText('No patients yet')).toBeVisible()

  // Import (replace)
  await page.goto('/settings/data')
  await chooseFile(page, 'Import backup', backupFile)
  const dialog = page.getByRole('dialog', { name: 'Import backup' })
  await expect(dialog.getByText('Patients')).toBeVisible()
  await expect(dialog.getByText('2', { exact: true }).first()).toBeVisible()
  await dialog.getByRole('button', { name: 'Replace everything' }).click()
  await expect(page.getByText('Backup restored: 2 patients.')).toBeVisible()

  // Everything is back
  await page.goto('/patients')
  await expect(page.getByRole('link', { name: 'Asha Rao' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Vikram Shah' })).toBeVisible()
  await page.goto('/settings/clinic')
  await expect(page.getByLabel('Clinic name')).toHaveValue('Spine Care Pune')
  await expect(page.getByRole('img', { name: 'Clinic logo' })).toBeVisible()
  await page.goto('/settings/data')
  await expect(page.getByText(/Last backup: \d{2} [A-Z][a-z]{2} \d{4}/)).toBeVisible()
})

test('rejects a file that is not a backup', async ({ page }) => {
  await finishSetup(page)
  await page.goto('/settings/data')
  await chooseFile(page, 'Import backup', {
    name: 'notes.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from('nope'),
  })
  await expect(page.getByText("This file isn't a PostureKit backup.")).toBeVisible()
})
