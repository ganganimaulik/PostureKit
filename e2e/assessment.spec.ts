import { expect, test, type Page } from '@playwright/test'
import { addPatient, finishSetup } from './helpers.ts'
import { makeJpeg, withExifOrientation } from './photos.ts'

// Runs against the e2e build, where VITE_POSE_ESTIMATOR=fake returns fixture keypoints.

const card = (page: Page, view: string) => page.locator(`[data-view="${view}"]`)

async function upload(page: Page, view: string, file: { name: string; buffer: Buffer }) {
  const chooser = page.waitForEvent('filechooser')
  await card(page, view)
    .getByRole('button', { name: /Upload photo|Replace photo/ })
    .click()
  await (await chooser).setFiles({ ...file, mimeType: 'image/jpeg' })
}

async function startAssessment(page: Page) {
  await finishSetup(page)
  await addPatient(page, 'Asha Rao')
  await page.getByRole('link', { name: 'New assessment' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'New assessment' })).toBeVisible()
  // The patient is already chosen when starting from their page.
  await expect(page.getByText('Asha Rao', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Continue to capture' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Standing assessment' })).toBeVisible()
}

test('capture photos, then inspect the AI landmarks', async ({ page }) => {
  await startAssessment(page)
  const photo = await makeJpeg(page, 600, 900)

  // One photo on its card.
  await upload(page, 'anterior', { name: 'front.jpg', buffer: photo })
  await expect(card(page, 'anterior').getByText('Photo check passed.')).toBeVisible()

  // Several at once, assigned to views from their file names.
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Add several photos' }).click()
  await (
    await chooser
  ).setFiles(
    ['posterior.jpg', 'lateral_right.jpg', 'lateral_left.jpg'].map((name) => ({
      name,
      mimeType: 'image/jpeg',
      buffer: photo,
    })),
  )
  const dialog = page.getByRole('dialog', { name: 'Add photos' })
  await expect(dialog.getByLabel('View for lateral_left.jpg')).toHaveValue('lateral_left')
  await dialog.getByRole('button', { name: 'Add 3 photos' }).click()
  for (const view of ['posterior', 'lateral_right', 'lateral_left']) {
    await expect(card(page, view).getByText('Photo check passed.')).toBeVisible()
  }

  // The heel close-up: the fake finds nobody, so landmarks start from the template.
  await upload(page, 'posterior_feet', { name: 'heels.jpg', buffer: photo })
  await expect(card(page, 'posterior_feet').getByText(/legs weren't found/)).toBeVisible()

  // Exclude a view with a reason, then include it again.
  await card(page, 'posterior_feet').getByRole('button', { name: 'Exclude' }).click()
  const exclude = page.getByRole('dialog')
  await exclude.getByRole('button', { name: "Patient can't stand unaided" }).click()
  await exclude.getByRole('button', { name: 'Exclude view' }).click()
  await expect(
    card(page, 'posterior_feet').getByText("Excluded: Patient can't stand unaided"),
  ).toBeVisible()
  await card(page, 'posterior_feet').getByRole('button', { name: 'Include again' }).click()
  await expect(card(page, 'posterior_feet').getByText(/legs weren't found/)).toBeVisible()

  // Analyse: one tab per photo, each with its landmarks.
  await page.getByRole('link', { name: 'Continue to analyse' }).click()
  const tabs = page.getByRole('tablist', { name: 'Views' })
  await expect(tabs.getByRole('tab')).toHaveCount(5)
  await expect(tabs.getByRole('tab', { name: /Front/ })).toContainText('12 to review')
  const overlay = page.getByTestId('landmark-overlay')
  await expect(overlay.locator('[data-landmark]')).toHaveCount(12)
  await expect(overlay.locator('[data-kind="ai"]')).toHaveCount(8)
  await expect(overlay.locator('[data-kind="estimated"]')).toHaveCount(4)

  await tabs.getByRole('tab', { name: /Right side/ }).click()
  await expect(overlay.locator('[data-landmark]')).toHaveCount(6)
  await expect(page.getByText('Patient faces image-right.')).toBeVisible()
  await tabs.getByRole('tab', { name: /Left side/ }).click()
  await expect(page.getByText('Patient faces image-left.')).toBeVisible()
  await tabs.getByRole('tab', { name: /Heels/ }).click()
  await expect(overlay.locator('[data-kind="estimated"]')).toHaveCount(8)

  // Re-run AI keeps working on the stored photo.
  await tabs.getByRole('tab', { name: /Front/ }).click()
  await page.getByRole('button', { name: 'Re-run AI' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Re-run AI' }).click()
  await expect(page.getByText('Unconfirmed landmarks updated.')).toBeVisible()

  // Everything persists: reload and find the draft on the patient's page.
  await page.reload()
  await expect(overlay.locator('[data-landmark]')).toHaveCount(12)
  await page.goto('/patients')
  await page.getByRole('link', { name: 'Asha Rao' }).click()
  await page.getByRole('link', { name: /Standing/ }).click()
  await expect(page).toHaveURL(/\/capture$/)
  await expect(card(page, 'lateral_left').getByText('Photo added')).toBeVisible()
})

test('applies EXIF orientation before storing the photo', async ({ page }) => {
  await startAssessment(page)
  // A 400 × 300 JPEG tagged "rotate 90° clockwise" is really a 300 × 400 portrait photo.
  const rotated = withExifOrientation(await makeJpeg(page, 400, 300), 6)
  await upload(page, 'anterior', { name: 'rotated.jpg', buffer: rotated })
  await expect(card(page, 'anterior').getByText('Photo added')).toBeVisible()
  await page.getByRole('link', { name: 'Continue to analyse' }).click()
  await expect(page.getByTestId('landmark-overlay')).toHaveAttribute('viewBox', '0 0 300 400')
})

test('the landmark overlay lines up with a landscape photo', async ({ page }) => {
  await startAssessment(page)
  await upload(page, 'anterior', { name: 'wide.jpg', buffer: await makeJpeg(page, 1200, 800) })
  await expect(card(page, 'anterior').getByText('Photo added')).toBeVisible()
  await page.getByRole('link', { name: 'Continue to analyse' }).click()
  const photo = page.getByRole('img', { name: 'Front photo with landmarks' })
  await photo.evaluate((img: HTMLImageElement) => img.decode())
  const image = await photo.boundingBox()
  const overlay = await page.getByTestId('landmark-overlay').boundingBox()
  for (const key of ['x', 'y', 'width', 'height'] as const) {
    expect(overlay?.[key], key).toBeCloseTo(image?.[key] ?? Number.NaN, 0)
  }
})

test('rejects HEIC photos with a friendly message', async ({ page }) => {
  await startAssessment(page)
  const chooser = page.waitForEvent('filechooser')
  await card(page, 'anterior').getByRole('button', { name: 'Upload photo' }).click()
  await (
    await chooser
  ).setFiles({ name: 'IMG_0001.HEIC', mimeType: 'image/heic', buffer: Buffer.from('heic') })
  await expect(page.getByText(/HEIC photos can't be used/)).toBeVisible()
  await expect(card(page, 'anterior').getByText('No photo yet')).toBeVisible()
})

test('takes a photo with the camera', async ({ page }) => {
  await startAssessment(page)
  await card(page, 'lateral_right').getByRole('button', { name: 'Use camera' }).click()
  const camera = page.getByRole('dialog', { name: 'Right side photo' })
  await expect(camera.getByLabel('Camera preview')).toBeVisible()
  await camera.getByRole('button', { name: 'Take photo' }).click()
  await expect(camera).toHaveCount(0)
  await expect(card(page, 'lateral_right').getByText('Photo added')).toBeVisible()
})
