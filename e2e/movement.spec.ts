import { expect, test } from '@playwright/test'
import { finishSetup, addPatient } from './helpers.ts'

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
