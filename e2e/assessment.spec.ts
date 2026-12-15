import { expect, test, type Page } from '@playwright/test'
import { newSittingAssessment } from './flows.ts'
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
  await page.getByRole('radio', { name: 'Standing', exact: true }).click()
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
  await expect(tabs.getByRole('tab', { name: /Front/ })).toContainText('Complete')
  const landmarks = page.getByRole('list', { name: 'Landmarks' }).getByRole('listitem')
  const showLandmarks = () => page.getByRole('tab', { name: 'Landmarks' }).click()
  await showLandmarks()
  await expect(landmarks).toHaveCount(12)
  await expect(landmarks.filter({ hasText: 'AI 95 %' })).toHaveCount(8)
  await expect(landmarks.filter({ hasText: 'Estimated' })).toHaveCount(4)

  await tabs.getByRole('tab', { name: /Right side/ }).click()
  await showLandmarks()
  await expect(landmarks.filter({ hasNotText: 'Not placed' })).toHaveCount(6)
  await tabs.getByRole('tab', { name: /Heels/ }).click()
  await showLandmarks()
  await expect(landmarks.filter({ hasText: 'Estimated' })).toHaveCount(8)

  // Everything persists: reload and find the draft on the patient's page.
  await tabs.getByRole('tab', { name: /Front/ }).click()
  await expect(page).toHaveURL(/view=anterior/)
  await page.reload()
  await showLandmarks()
  await expect(landmarks).toHaveCount(12)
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
  const thumbnail = card(page, 'anterior').getByRole('img', { name: 'Front photo' })
  await expect
    .poll(() =>
      thumbnail.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]),
    )
    .toEqual([300, 400])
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

test('Quick Live keeps one camera open, resumes missing views and saves to detailed analysis', async ({
  page,
}) => {
  await startAssessment(page)
  const start = page.getByRole('button', { name: 'Start Quick Live' })
  await start.click()
  const dialog = page.getByRole('dialog')
  const readings = dialog.getByRole('region', { name: 'Live measurements' })
  await expect(readings).toContainText('Shoulder level')
  await expect(readings).toContainText('°')
  const video = dialog.getByLabel('Camera preview')
  const track = await video.evaluate(
    (v) => ((v as HTMLVideoElement).srcObject as MediaStream).getVideoTracks()[0].id,
  )
  const next = dialog.getByRole('button', { name: 'Capture & next' })
  await next.click()
  await expect(dialog).toContainText('2 of 4')
  await expect(readings).toContainText('Shoulder level')
  expect(
    await video.evaluate(
      (v) => ((v as HTMLVideoElement).srcObject as MediaStream).getVideoTracks()[0].id,
    ),
  ).toBe(track)
  await dialog.getByRole('button', { name: 'Close camera' }).click()
  await expect(page.getByRole('heading', { name: 'Preliminary measurements' })).toBeVisible()
  await start.click()
  await expect(dialog).toContainText('1 of 3')
  await expect(dialog).toContainText('Back photo')
  await next.click()
  await expect(dialog).toContainText('Right side photo')
  await next.click()
  await expect(dialog).toContainText('Left side photo')
  await dialog.getByRole('button', { name: 'Capture & finish' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(start).toHaveCount(0)
  await expect(card(page, 'posterior_feet')).toContainText('No photo yet')
  await page.getByRole('link', { name: 'Edit landmarks' }).click()
  await expect(page.getByRole('tablist', { name: 'Views' }).getByRole('tab')).toHaveCount(4)
})

test('Quick Live captures both sitting sides and keeps the optional detailed workflow available', async ({
  page,
}) => {
  await finishSetup(page)
  await addPatient(page, 'Test Patient')
  await newSittingAssessment(page)
  await page.getByRole('button', { name: 'Start Quick Live' }).click()
  const dialog = page.getByRole('dialog')
  const readings = dialog.getByRole('region', { name: 'Live measurements' })
  await expect(readings).toContainText('°')
  await dialog.getByRole('button', { name: 'Rotate 90°' }).click()
  await expect(readings).toContainText('°')
  await dialog.getByRole('button', { name: 'Capture & next' }).click()
  await expect(dialog).toContainText('Left side photo')
  await expect(readings).toContainText('°')
  await dialog.getByRole('button', { name: 'Capture & finish' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Preliminary measurements' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Retake' })).toHaveCount(2)
})

test('Quick Live blocks a stopped camera even before disconnect events arrive, then resumes on the same view', async ({
  page,
}) => {
  await startAssessment(page)
  await page.getByRole('button', { name: 'Start Quick Live' }).click()
  const dialog = page.getByRole('dialog')
  const next = dialog.getByRole('button', { name: 'Capture & next' })
  const readings = dialog.getByRole('region', { name: 'Live measurements' })
  await expect(readings).toContainText('Shoulder level')
  await next.click()
  await expect(dialog).toContainText('2 of 4')
  await expect(readings).toContainText('Shoulder level')
  // Stop and click in the same browser task, before React can disable the shutter.
  await next.evaluate((button) => {
    const video = document.querySelector('video')!
    const stream = video.srcObject as MediaStream
    stream.getVideoTracks()[0].stop()
    ;(button as HTMLButtonElement).click()
  })
  await expect(dialog.getByRole('alert')).toContainText('Camera disconnected')
  await expect(next).toBeDisabled()
  await expect(readings).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Reconnect camera' }).click()
  await expect(readings).toContainText('Shoulder level')
  await expect(dialog).toContainText('2 of 4')
  await next.click()
  await expect(dialog).toContainText('3 of 4')
  await dialog.getByRole('button', { name: 'Close camera' }).click()
  await expect(card(page, 'anterior')).toContainText('Photo added')
  await expect(card(page, 'posterior')).toContainText('Photo added')
  await expect(card(page, 'lateral_right')).toContainText('No photo yet')
})

test('detailed capture cancels a running timer on camera loss', async ({ page }) => {
  await startAssessment(page)
  await card(page, 'anterior').getByRole('button', { name: 'Use camera' }).click()
  const dialog = page.getByRole('dialog')
  const shutter = dialog.getByRole('button', { name: 'Take photo' })
  await dialog.getByRole('button', { name: '3 s timer off' }).click()
  await shutter.click()
  await expect(dialog.getByText('3', { exact: true })).toBeVisible()
  await dialog.getByLabel('Camera preview').evaluate((v) => {
    const stream = (v as HTMLVideoElement).srcObject as MediaStream
    stream.getVideoTracks()[0].stop()
  })
  await expect(dialog.getByRole('alert')).toContainText('Camera disconnected')
  await expect(shutter).toBeDisabled()
  await dialog.getByRole('button', { name: 'Reconnect camera' }).click()
  await expect(shutter).toBeEnabled()
  await dialog.getByRole('button', { name: '3 s timer on' }).click()
  await shutter.click()
  await expect(dialog).toHaveCount(0)
  await expect(card(page, 'anterior')).toContainText('Photo added')
})

test('Quick Live measures a squat from the front and both sides and opens detailed analysis', async ({
  page,
}) => {
  await finishSetup(page)
  await addPatient(page, 'Test Patient')
  await page.getByRole('link', { name: 'New assessment' }).click()
  await page.getByRole('radio', { name: 'Squat', exact: true }).click()
  await page.getByRole('button', { name: 'Continue to capture' }).click()
  await page.getByRole('button', { name: 'Start Quick Live' }).click()
  const dialog = page.getByRole('dialog')
  const readings = dialog.getByRole('region', { name: 'Live measurements' })
  for (const label of ['Shin tilt (R)', 'Shin tilt (L)'])
    await expect(readings).toContainText(label)
  for (const side of ['R', 'L']) {
    await dialog.getByRole('button', { name: 'Capture & next' }).click()
    for (const label of ['Trunk lean', 'Hip angle', 'Knee angle', 'Shin lean'])
      await expect(readings).toContainText(label + ' (' + side + ')')
  }
  await dialog.getByRole('button', { name: 'Capture & finish' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Preliminary measurements' })).toBeVisible()
  await page.getByRole('link', { name: 'Edit landmarks' }).click()
  await expect(page.getByRole('tablist', { name: 'Views' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('tablist', { name: 'Views' }).getByRole('tab')).toHaveCount(3)
})

test('Quick Live manual override saves out of order and resumes automatic detection', async ({
  page,
}) => {
  await startAssessment(page)
  await page.getByRole('button', { name: 'Start Quick Live' }).click()
  const dialog = page.getByRole('dialog')
  const position = dialog.getByLabel('Live position')
  const next = dialog.getByRole('button', { name: 'Capture & next' })
  await expect(position).toHaveValue('')
  await expect(next).toBeDisabled()
  await expect(dialog.getByRole('heading')).toContainText('Front photo')
  await position.selectOption('lateral_left')
  await expect(dialog.getByRole('heading')).toContainText('Left side photo')
  await expect(dialog.getByRole('region', { name: 'Live measurements' })).toContainText('Body lean')
  await next.click()
  await expect(dialog).toContainText('2 of 4')
  await expect(position).toHaveValue('')
  await expect(position.locator('option[value="lateral_left"]')).toHaveCount(0)
  await expect(dialog.getByRole('heading')).toContainText('Front photo')
  await dialog.getByRole('button', { name: 'Close camera' }).click()
  await expect(card(page, 'lateral_left')).toContainText('Photo added')
  await expect(card(page, 'anterior')).toContainText('No photo yet')
})
