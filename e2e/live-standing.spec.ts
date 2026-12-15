import { expect, test } from '@playwright/test'
import { addPatient, finishSetup } from './helpers.ts'

test('standing live estimates are labelled, with side-view pelvic tilt from two markers', async ({
  page,
}) => {
  await finishSetup(page)
  await addPatient(page, 'Test Patient')
  await page.getByRole('link', { name: 'New assessment' }).click()
  await page.getByRole('button', { name: 'Continue to capture' }).click()
  // A portrait stream with magenta dots near the hip of the fixture side pose.
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas')
      canvas.width = 600
      canvas.height = 900
      const stream = canvas.captureStream(10)
      const ctx = canvas.getContext('2d')!
      const draw = () => {
        ctx.fillStyle = '#324352'
        ctx.fillRect(0, 0, 600, 900)
        ctx.fillStyle = '#ff00de'
        ctx.fillRect(255, 395, 11, 11)
        ctx.fillRect(335, 405, 11, 11)
        if (stream.active) requestAnimationFrame(draw)
      }
      draw()
      return stream
    }
  })
  await page.getByRole('button', { name: 'Start Quick Live' }).click()
  const dialog = page.getByRole('dialog')
  const panel = dialog.getByRole('region', { name: 'Live measurements' })
  const next = dialog.getByRole('button', { name: 'Capture & next' })
  const term = (text: string) => panel.locator('dt').filter({ hasText: text }).first()
  await expect(term('Pelvic level')).toContainText('Estimated')
  await expect(term('Shoulder level')).toHaveText('Shoulder level')
  await expect(term('Knee alignment')).toContainText('Estimated')
  await expect(panel).toContainText('% width')
  await next.click()
  await expect(term('Ankle')).toContainText('Estimated')
  await next.click()
  await expect(term('Forward head')).toContainText('Estimated')
  await expect(term('Rounded shoulders')).toContainText('Estimated')
  await expect(term('Body lean')).toContainText('Estimated')
  await expect(term('Pelvic tilt')).toHaveCount(0)
  await panel.getByRole('button', { name: 'Pelvic tilt off' }).click()
  await expect(term('Pelvic tilt')).toContainText('Estimated')
  await expect(panel).toContainText('anterior tilt')
  await expect(next).toBeInViewport()
  await next.click()
  await expect(panel).toContainText('posterior tilt')
  await panel.getByRole('button', { name: 'Pelvic tilt on' }).click()
  await expect(term('Pelvic tilt')).toHaveCount(0)
})
