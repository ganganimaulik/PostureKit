import { expect, type Page } from '@playwright/test'

/** A 1 × 1 PNG, for logo uploads. */
export const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

/** Completes first-run setup: saves a clinic name if given, otherwise skips. */
export async function finishSetup(page: Page, clinicName?: string) {
  await page.goto('/setup')
  if (clinicName) {
    await page.getByLabel('Clinic name').fill(clinicName)
    await page.getByRole('button', { name: 'Save and continue' }).click()
  } else {
    await page.getByRole('button', { name: 'Skip for now' }).click()
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
}

/** Picks a file through the browser's file chooser, as a user would. */
export async function chooseFile(
  page: Page,
  button: string,
  file: string | { name: string; mimeType: string; buffer: Buffer },
) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: button }).click()
  await (await chooser).setFiles(file)
}

/** Adds a patient through the form and waits for their detail page. */
export async function addPatient(page: Page, fullName: string) {
  await page.goto('/patients/new')
  await page.getByLabel('Full name').fill(fullName)
  await page.getByRole('button', { name: 'Add patient' }).click()
  await expect(page.getByRole('heading', { level: 1, name: fullName })).toBeVisible()
}
