import { expect, test, type Page } from '@playwright/test'
import { addSittingPhotos, newSittingAssessment, reviewAndFinalize } from './flows.ts'
import { addPatient, finishSetup } from './helpers.ts'

// Review, finalize, reopen, the dashboard, patient trends and reference ranges (docs/SPEC.md §5,
// M5), with the fake estimator.

async function sittingDraft(page: Page) {
  await finishSetup(page)
  await addPatient(page, 'Meera Iyer')
  await newSittingAssessment(page)
}

test('review, finalize and reopen; the dashboard and trends follow', async ({ page }) => {
  await sittingDraft(page)

  // The dashboard lists the draft and carries on at the capture step.
  await page.goto('/')
  const drafts = page.getByRole('list', { name: 'Drafts to finish' })
  await expect(drafts).toContainText('Meera Iyer')
  await expect(drafts).toContainText('No photos yet')
  await drafts.getByRole('link', { name: /Add photos/ }).click()
  await expect(page).toHaveURL(/\/capture$/)
  await page.getByRole('link', { name: 'Review', exact: true }).click()
  await expect(page.getByText('Not ready to finalize')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Finalize' })).toBeDisabled()
  await page.getByRole('link', { name: 'Capture', exact: true }).click()
  await addSittingPhotos(page)

  await page.getByRole('link', { name: 'Continue to review' }).click()
  await expect(page.getByRole('table', { name: 'Head and neck' })).toContainText(
    'Craniovertebral angle (CVA) (right)',
  )

  await expect(page.getByText('Ready to finalize')).toBeVisible()
  await expect(page.getByRole('table', { name: 'Right vs left' })).toBeVisible()
  const observations = page.getByLabel('Observations', { exact: true })
  await expect(observations).not.toHaveValue('')
  await page
    .getByLabel('Clinician notes and recommendations')
    .fill('Raise the screen; review in 6 weeks.')
  await page.getByRole('button', { name: 'Finalize' }).click()
  await expect(page.getByText('Assessment finalized.')).toBeVisible()
  await expect(page.getByText(/^Finalized \d{2} \w{3} \d{4}/)).toBeVisible()
  await expect(page.getByText('Raise the screen; review in 6 weeks.')).toBeVisible()

  // Read-only everywhere until reopened.
  await page.getByRole('link', { name: 'Capture', exact: true }).click()
  await expect(page.getByText('This assessment is finalized')).toBeVisible()
  await expect(page.getByRole('button', { name: /Upload photo|Replace photo/ })).toHaveCount(0)
  await page.getByRole('link', { name: 'Analyse', exact: true }).click()
  await expect(page.getByRole('application', { name: /photo with landmarks/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0)

  // The dashboard and the patient's trends show it.
  await page.goto('/')
  await expect(page.getByRole('list', { name: 'Recent assessments' })).toContainText('Meera Iyer')
  await expect(page.getByRole('list', { name: 'Drafts to finish' })).toHaveCount(0)
  await page.getByRole('list', { name: 'Recent assessments' }).getByRole('link').first().click()
  await expect(page).toHaveURL(/\/review$/)
  await page.goto('/patients')
  await page.getByRole('link', { name: 'Meera Iyer' }).click()
  await expect(page.getByLabel('Measurement')).toBeVisible()
  await expect(page.locator('.recharts-surface')).toBeVisible()
  await expect(page.getByRole('table', { name: /by date/ }).getByRole('row')).toHaveCount(2)
  await expect(page.getByText('Finalize another assessment to see how this changes.')).toBeVisible()

  // Reopen makes it a draft again, keeping the notes.
  await page.getByRole('link', { name: /Sitting/ }).click()
  await page.getByRole('button', { name: 'Reopen' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reopen' }).click()
  await expect(page.getByText('Reopened as a draft.')).toBeVisible()
  await expect(page.getByLabel('Clinician notes and recommendations')).toHaveValue(
    'Raise the screen; review in 6 weeks.',
  )
  await expect(page.getByRole('button', { name: 'Finalize' })).toBeEnabled()

  // Clear the saved notes and finalize before the debounced save runs.
  await page.getByLabel('Clinician notes and recommendations').fill('')
  await page.getByRole('button', { name: 'Finalize' }).click()
  await expect(page.getByText('No notes.')).toBeVisible()
  await page.reload()
  await expect(page.getByText('No notes.')).toBeVisible()
})

test('edit and reset a reference range', async ({ page }) => {
  await finishSetup(page)
  await page.goto('/settings/ranges')
  await expect(page.getByRole('link', { name: 'View source', exact: true })).toHaveAttribute(
    'href',
    /PMC11012400/,
  )
  await expect(page.getByText(/Standing Q-angle averages/)).toBeVisible()
  await expect(
    page.getByText('Default reference values come from published literature and guidelines.'),
  ).toBeVisible()
  await page.getByRole('tab', { name: 'Sitting' }).click()
  await page.getByRole('button', { name: 'Edit Viewing angle range' }).click()
  const dialog = page.getByRole('dialog', { name: 'Viewing angle' })
  await dialog.getByLabel('Normal minimum (°)').fill('25')
  await expect(dialog.getByText('The normal minimum is above the normal maximum.')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Save range' })).toBeDisabled()
  await dialog.getByLabel('Normal minimum (°)').fill('10')
  await dialog.getByLabel('Note (optional)').fill('Agreed with our lead')
  await dialog.getByRole('button', { name: 'Save range' }).click()
  await expect(page.getByText('Viewing angle: range saved.')).toBeVisible()
  const row = page
    .getByRole('listitem')
    .filter({ hasText: 'Angle from horizontal eye level down to the centre' })
  await expect(row).toContainText('Clinic')
  await expect(row).toContainText('Agreed with our lead')

  await page.getByRole('button', { name: 'Edit Viewing angle range' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Reset to default' }).click()
  await expect(row).toContainText('Default')
  await expect(row).not.toContainText('Clinic')
})

test('finalizes a single sitting photo and skips the empty side', async ({ page }) => {
  await sittingDraft(page)
  await addSittingPhotos(page, ['sit_right'])
  await reviewAndFinalize(page)
  const head = page.getByRole('table', { name: 'Head and neck' })
  await expect(head).toContainText('Craniovertebral angle (CVA) (right)')
  await expect(head).not.toContainText('(left)')
})
