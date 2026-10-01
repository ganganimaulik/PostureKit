import { expect, test } from '@playwright/test'
import { finishSetup } from './helpers.ts'

test('create → edit → delete a patient', async ({ page }) => {
  await finishSetup(page)

  // Create
  await page.goto('/patients')
  await expect(page.getByText('No patients yet')).toBeVisible()
  await page.getByRole('link', { name: 'Add patient' }).first().click()
  await expect(page.getByLabel('Patient code')).toHaveValue('P-0001')
  await page.getByLabel('Full name').fill('Asha Rao')
  await page.getByRole('radio', { name: 'Female' }).click()
  await page.getByLabel('Date of birth').fill('1990-04-12')
  await page.getByLabel('Height (cm)').fill('162')
  await page.getByRole('button', { name: 'Add patient' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Asha Rao' })).toBeVisible()
  await expect(page.getByText('12 Apr 1990')).toBeVisible()
  await expect(page.getByText('162 cm')).toBeVisible()
  await expect(page.getByText('Female')).toBeVisible()

  // Edit
  await page.getByRole('link', { name: 'Edit' }).click()
  await expect(page.getByLabel('Full name')).toHaveValue('Asha Rao')
  await page.getByLabel('Full name').fill('Asha R. Rao')
  await page.getByLabel('Height (cm)').fill('163.5')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Asha R. Rao' })).toBeVisible()
  await expect(page.getByText('163.5 cm')).toBeVisible()

  // Codes are unique, ignoring case
  await page.goto('/patients/new')
  await expect(page.getByLabel('Patient code')).toHaveValue('P-0002')
  await page.getByLabel('Patient code').fill('p-0001')
  await page.getByLabel('Full name').fill('Someone Else')
  await page.getByRole('button', { name: 'Add patient' }).click()
  await expect(
    page.getByText('Patient code P-0001 is already used by another patient.'),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Cancel' }).click()

  // Search, then delete with type-to-confirm
  await expect(page).toHaveURL('/patients')
  await page.getByRole('searchbox', { name: 'Search patients' }).fill('asha')
  await page.getByRole('link', { name: 'Asha R. Rao' }).click()
  await page.getByRole('button', { name: 'Delete' }).click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog.getByRole('button', { name: 'Delete patient' })).toBeDisabled()
  await dialog.getByLabel(/to confirm/).fill('P-0001')
  await dialog.getByRole('button', { name: 'Delete patient' }).click()

  await expect(page).toHaveURL('/patients')
  await expect(page.getByText('No patients yet')).toBeVisible()
})
