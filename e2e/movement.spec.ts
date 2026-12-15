import { expect, test } from '@playwright/test'
import { finishSetup, addPatient, chooseFile } from './helpers.ts'

test('record, replay and compare squat visits', async ({ page }) => {
  await finishSetup(page)
  await addPatient(page, 'Asha Rao')
  await page.getByRole('link', { name: 'Dynamic movement' }).click()
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  for (const duration of [4200, 2200]) {
    await button('Record squat').click()
    await button('Start recording').click()
    await expect(button('Finish recording')).toBeVisible()
    // Let the simulated two-second squat cycle finish before stopping the camera.
    await page.waitForTimeout(duration)
    await button('Finish recording').click()
    await expect(button('Bottom')).toBeVisible()
    await button('Bottom').click()
    await expect(page.locator('strong').getByText('Bottom')).toBeVisible()
    await expect(page.locator('svg polyline')).toHaveCount(1)
    if (duration === 4200) await expect(button('Rep 2')).toBeVisible()
  }
  await page.reload()
  await expect(page.getByText('Compare repetitions')).toBeVisible()
  await page.getByLabel('Playback speed').selectOption('0.25')
  await button('Play').click()
  await expect(page.getByLabel('Recording frame')).not.toHaveValue('0')
  await button('Pause').click()
  await page.getByLabel('Joint overlay').uncheck()
  await expect(page.locator('svg polyline')).toHaveCount(0)
  page.once('dialog', (dialog) => dialog.accept())
  await button('Delete recording').click()
  await expect(button('Rep 2')).toBeVisible()
})

test('upload a clip without camera access and review the saved visit', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined })
  })
  await finishSetup(page)
  await addPatient(page, 'Asha Rao')
  await page.getByRole('link', { name: 'Dynamic movement' }).click()
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await chooseFile(page, 'Upload video', {
    name: 'broken.mp4',
    buffer: Buffer.from('invalid'),
    mimeType: 'video/mp4',
  })
  await expect(page.getByText(/could not read the video/)).toBeVisible()
  await expect(button('Analyse video')).toBeDisabled()
  await button('Cancel').click()
  await chooseFile(page, 'Upload video', 'e2e/fixtures/movement.webm')
  await page.getByLabel('Side facing camera').selectOption('R')
  await page.getByLabel('Start (s)').fill('0.5')
  await page.getByLabel('End (s)').fill('4')
  await expect(button('Analyse video')).toBeDisabled()
  await page.getByLabel('End (s)').fill('2.7')
  await button('Analyse video').click()
  await expect(button('Bottom')).toBeVisible()
  await expect(page.getByLabel('Recording frame')).toHaveAttribute('max', '32')
  await page.reload()
  await expect(page.getByRole('option', { name: /Right/ })).toHaveCount(1)
  await button('Bottom').click()
  await expect(page.locator('strong').getByText('Bottom')).toBeVisible()
  await chooseFile(page, 'Upload video', 'e2e/fixtures/movement.webm')
  await button('Analyse video').click()
  await expect(page.getByText('Compare repetitions')).toBeVisible()
})
