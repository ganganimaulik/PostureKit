import { expect, type Page } from '@playwright/test'
import { makeJpeg } from './photos.ts'

// The sitting assessment flow with the fake estimator, shared by the specs that need a draft or
// a finalized assessment.

/** From the patient's page: a new sitting assessment, at its capture step. */
export async function newSittingAssessment(page: Page) {
  await page.getByRole('link', { name: 'New assessment' }).click()
  await page.getByRole('radio', { name: 'Sitting' }).click()
  await page.getByRole('button', { name: 'Continue to capture' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Sitting assessment' })).toBeVisible()
}

export async function addSittingPhotos(page: Page) {
  const photo = await makeJpeg(page, 600, 900)
  for (const view of ['sit_right', 'sit_left']) {
    const card = page.locator(`[data-view="${view}"]`)
    const chooser = page.waitForEvent('filechooser')
    await card.getByRole('button', { name: 'Upload photo' }).click()
    await (await chooser).setFiles({ name: `${view}.jpg`, mimeType: 'image/jpeg', buffer: photo })
    await expect(card.getByText('Photo added')).toBeVisible()
  }
}

export async function confirmView(page: Page, tab: RegExp) {
  await page.getByRole('tablist', { name: 'Views' }).getByRole('tab', { name: tab }).click()
  await page.getByRole('button', { name: 'Confirm all (9)' }).click()
  await expect(
    page.getByRole('tablist', { name: 'Views' }).getByRole('tab', { name: tab }),
  ).toContainText('Complete')
}

/** From the capture step with both photos: confirms every landmark and finalizes. */
export async function confirmAndFinalize(page: Page) {
  await page.getByRole('link', { name: 'Continue to analyse' }).click()
  await confirmView(page, /Right side/)
  await confirmView(page, /Left side/)
  await expect(page.getByRole('toolbar').getByText('Saved')).toBeVisible()
  await page.getByRole('link', { name: 'Continue to review' }).click()
  await expect(page.getByText('Ready to finalize')).toBeVisible()
  await page.getByRole('button', { name: 'Finalize' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Finalize' }).click()
  await expect(page.getByText('Assessment finalized.')).toBeVisible()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
}

export async function confirmEveryLandmark(page: Page, tab: string) {
  const viewTab = page
    .getByRole('tablist', { name: 'Views' })
    .getByRole('tab', { name: new RegExp(`^${tab.replace(/[()]/g, '\\$&')}`) })
  await viewTab.click()
  await expect(page.getByRole('application', { name: /photo with landmarks$/ })).toBeVisible()
  await page.getByRole('button', { name: /^Confirm all/ }).click()
  await expect(viewTab).toContainText('Complete')
}
