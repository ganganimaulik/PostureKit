import { expect, test } from '@playwright/test'

const REMINDER = 'Your data is stored in this browser only. Export a backup regularly.'

test('first run requires clinic setup, then shows the clinic name', async ({ page }) => {
  await page.goto('/patients')
  await expect(page).toHaveURL('/setup')
  await expect(page.getByRole('heading', { level: 1, name: 'Set up your clinic' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0)

  await page.getByLabel('Clinic name').fill('Spine Care Pune')
  await page.getByLabel('Default clinician name').fill('Dr Mehta')
  await page.getByRole('button', { name: 'Save and continue' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()

  await page.goto('/settings/clinic')
  await expect(page.getByLabel('Clinic name')).toHaveValue('Spine Care Pune')
  await expect(page.getByLabel('Default clinician name')).toHaveValue('Dr Mehta')
})

test('setup can be skipped; the backup reminder can be dismissed', async ({ page }) => {
  await page.goto('/setup')
  await page.getByRole('button', { name: 'Skip for now' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()

  await expect(page.getByText(REMINDER)).toBeVisible()
  await page.getByRole('button', { name: 'Dismiss backup reminder' }).click()
  await expect(page.getByText(REMINDER)).toHaveCount(0)

  // Setup isn't asked for again, and the reminder stays snoozed.
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
  await expect(page.getByText(REMINDER)).toHaveCount(0)
})
