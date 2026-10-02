import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { addSittingPhotos, confirmAndFinalize, newSittingAssessment } from './flows.ts'
import { addPatient, finishSetup } from './helpers.ts'

// docs/SPEC.md §11: WCAG 2.1 AA for forms and navigation. axe checks each screen, empty and with
// data, and the main dialogs.

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']

async function expectAccessible(page: Page, screen: string) {
  // No hover styles, and no dialog mid-fade (it reads as low contrast): wait for every finite
  // animation to end (spinners run forever).
  await page.mouse.move(0, 0)
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity,
      ),
  )
  // Toasts are transient, and sonner fades the ones stacked behind the newest on purpose.
  const { violations } = await new AxeBuilder({ page })
    .withTags(WCAG)
    .exclude('[data-sonner-toaster]')
    .analyze()
  // One line per element, with axe's reason (for contrast: the colours and the ratio).
  const found = violations.flatMap((v) =>
    v.nodes.map((n) => {
      const reasons = [...n.any, ...n.all, ...n.none].map((check) => check.message)
      return `${v.id} (${v.impact}) ${n.target.join(' ')}: ${reasons.join('; ')}`
    }),
  )
  expect(found, screen).toEqual([])
}

test('screens without data', async ({ page }) => {
  await page.goto('/setup')
  await expect(page.getByLabel('Clinic name')).toBeVisible()
  await expectAccessible(page, 'setup')
  await finishSetup(page)
  await expectAccessible(page, 'dashboard, empty')
  await page.goto('/patients')
  await expect(page.getByRole('heading', { level: 1, name: 'Patients' })).toBeVisible()
  await expectAccessible(page, 'patients, empty')
  await page.goto('/patients/new')
  await expect(page.getByLabel('Full name')).toBeVisible()
  await page.getByRole('button', { name: 'Add patient' }).click()
  await expect(page.getByLabel('Full name')).toHaveAttribute('aria-invalid', 'true')
  await expectAccessible(page, 'patient form with errors')
  await page.goto('/assessments/new')
  await expect(page.getByRole('radio', { name: 'Sitting' })).toBeVisible()
  await expectAccessible(page, 'new assessment')
  await page.goto('/settings/clinic')
  await expect(page.getByLabel('Clinic name')).toBeVisible()
  await expectAccessible(page, 'settings: clinic')
  await page.goto('/settings/ranges')
  await expect(page.getByRole('tab', { name: 'Sitting' })).toBeVisible()
  await expectAccessible(page, 'settings: reference ranges')
  await page.goto('/settings/data')
  await expect(page.getByRole('button', { name: 'Delete all data' })).toBeVisible()
  await expectAccessible(page, 'settings: data')
  await page.getByRole('button', { name: 'Delete all data' }).click()
  await expect(page.getByRole('alertdialog').or(page.getByRole('dialog'))).toBeVisible()
  await expectAccessible(page, 'delete all data dialog')
  await page.keyboard.press('Escape')
  await page.goto('/settings/ranges')
  await page.getByRole('button', { name: 'Edit Craniovertebral angle (CVA) range' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expectAccessible(page, 'reference range dialog')
  await page.goto('/no-such-page')
  await expectAccessible(page, 'not found')
})

test('an assessment from capture to report, and compare @wide', async ({ page }) => {
  await finishSetup(page, 'Lakeside Physio')
  await addPatient(page, 'Meera Iyer')
  const patient = page.url()
  await newSittingAssessment(page)
  await expectAccessible(page, 'capture, no photos')
  await addSittingPhotos(page)
  await expectAccessible(page, 'capture with photos')
  await page.getByRole('link', { name: 'Continue to analyse' }).click()
  await expect(page.getByRole('application', { name: /photo with landmarks/ })).toBeVisible()
  await expectAccessible(page, 'analyse')
  await page.getByRole('tab', { name: 'Landmarks' }).click()
  await expectAccessible(page, 'analyse, landmarks')
  await page.getByRole('link', { name: 'Review', exact: true }).click()
  await expect(page.getByText('Not ready to finalize')).toBeVisible()
  await expectAccessible(page, 'review, draft')
  await page.getByRole('link', { name: 'Capture', exact: true }).click()
  await confirmAndFinalize(page)
  await expectAccessible(page, 'review, finalized')
  await page.getByRole('link', { name: 'Report', exact: true }).click()
  await page.getByRole('button', { name: 'Create report' }).click()
  await expect(page.getByRole('link', { name: 'Download PDF' })).toHaveAttribute('href', /^blob:/, {
    timeout: 30_000,
  })
  await expectAccessible(page, 'report')

  await page.goto(patient)
  await newSittingAssessment(page)
  await addSittingPhotos(page)
  await confirmAndFinalize(page)
  await page.goto(patient)
  await expect(page.locator('.recharts-surface')).toBeVisible()
  await expectAccessible(page, 'patient with trends')
  await page.getByRole('button', { name: 'Compare' }).click()
  await expect(page.getByRole('dialog', { name: 'Compare two assessments' })).toBeVisible()
  await expectAccessible(page, 'compare dialog')
  await page.getByRole('dialog').getByRole('link', { name: 'Compare' }).click()
  await expect(page.getByRole('table', { name: 'Measurements before and after' })).toBeVisible()
  await expect(page.getByRole('img', { name: /^Right side/ }).first()).toBeVisible()
  await expectAccessible(page, 'compare')
  await page.goto('/')
  await expect(page.getByRole('list', { name: 'Recent assessments' })).toBeVisible()
  await expectAccessible(page, 'dashboard with data')
})
