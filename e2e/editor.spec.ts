import { expect, test, type Page } from '@playwright/test'
import { addPatient, finishSetup } from './helpers.ts'
import { makeJpeg } from './photos.ts'

// The landmark editor (docs/SPEC.md §9) with the fake estimator's fixture keypoints.

interface KonvaNode {
  getAbsolutePosition(): { x: number; y: number }
  isAncestorOf(node: KonvaNode): boolean
}

interface KonvaHook {
  stages: {
    container(): HTMLElement
    findOne(selector: string): KonvaNode | undefined
    getIntersection(point: { x: number; y: number }): KonvaNode | null
  }[]
}

/**
 * Page coordinates of a landmark on the canvas (the e2e build exposes Konva as __konva), once a
 * press there would grab it. The stage only appears after its container's first resize report,
 * and Konva hit-tests against a hit canvas it redraws on the next animation frame, so this
 * checks every frame until that hit canvas has the landmark under the point.
 */
async function landmarkAt(page: Page, id: string): Promise<{ x: number; y: number }> {
  const point = await page.waitForFunction((landmark) => {
    const stage = (window as unknown as { __konva?: KonvaHook }).__konva?.stages.at(-1)
    const node = stage?.findOne(`#landmark-${landmark}`)
    if (!stage || !node) return null
    const p = node.getAbsolutePosition()
    const hit = stage.getIntersection(p)
    if (!hit || !node.isAncestorOf(hit)) return null
    const box = stage.container().getBoundingClientRect()
    return { x: box.left + p.x, y: box.top + p.y }
  }, id)
  return (await point.jsonValue())!
}

const canvas = (page: Page, view = 'Front') =>
  page.getByRole('application', { name: `${view} photo with landmarks` })

const row = (page: Page, label: string) =>
  page.getByRole('list', { name: 'Landmarks' }).getByRole('listitem').filter({ hasText: label })

async function openEditor(page: Page, views: Record<string, string>, protocol = 'Standing') {
  await finishSetup(page)
  await addPatient(page, 'Ravi Kumar')
  await page.getByRole('link', { name: 'New assessment' }).click()
  if (protocol !== 'Standing') await page.getByRole('radio', { name: protocol }).click()
  await page.getByRole('button', { name: 'Continue to capture' }).click()
  const photo = await makeJpeg(page, 600, 900)
  for (const [view, name] of Object.entries(views)) {
    const card = page.locator(`[data-view="${view}"]`)
    const chooser = page.waitForEvent('filechooser')
    await card.getByRole('button', { name: 'Upload photo' }).click()
    await (await chooser).setFiles({ name, mimeType: 'image/jpeg', buffer: photo })
    await expect(card.getByText('Photo added')).toBeVisible()
  }
  await page.getByRole('link', { name: 'Continue to analyse' }).click()
}

async function showLandmarks(page: Page) {
  await page.getByRole('tab', { name: 'Landmarks' }).click()
}

test('edit with the keyboard, undo and redo, and it saves', async ({ page }) => {
  await openEditor(page, { anterior: 'front.jpg' })
  await canvas(page).focus()
  await page.keyboard.press('Tab')
  await expect(page.getByText('Right ear lobule · AI 95 % · to review')).toBeVisible()

  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Shift+ArrowDown')
  await expect(page.getByText('Right ear lobule · Placed by hand · confirmed')).toBeVisible()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(page.getByText('Right ear lobule · AI 95 % · to review')).toBeVisible()
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect(page.getByText('Right ear lobule · Placed by hand · confirmed')).toBeVisible()

  // Enter confirms an estimated landmark where it is.
  for (let i = 0; i < 4; i++) await page.keyboard.press('Tab')
  await expect(page.getByText('Right ASIS · Estimated · to review')).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Right ASIS · Estimated · confirmed')).toBeVisible()

  await expect(page.getByRole('toolbar').getByText('Saved')).toBeVisible()
  await page.reload()
  await showLandmarks(page)
  await expect(row(page, 'Right ear lobule')).toContainText('Placed by hand · confirmed')
  await expect(row(page, 'Right ASIS')).toContainText('Estimated · confirmed')
  await expect(page.getByRole('tab', { name: /Front/ })).toContainText('10 to review')
})

test('drag a landmark with the mouse, with the loupe', async ({ page }) => {
  await openEditor(page, { anterior: 'front.jpg' })
  await expect(canvas(page)).toBeVisible()
  const start = await landmarkAt(page, 'ACR_R')
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x + 10, start.y + 6, { steps: 4 })
  await page.mouse.move(start.x + 20, start.y + 12, { steps: 4 })
  await expect(page.locator('canvas.rounded-full')).toBeVisible()
  await page.mouse.up()
  await expect(page.locator('canvas.rounded-full')).toHaveCount(0)
  await expect(page.getByText('Right acromion · Placed by hand · confirmed')).toBeVisible()
  const end = await landmarkAt(page, 'ACR_R')
  expect(end.x).toBeGreaterThan(start.x + 15)
  // The shoulder level follows the moved point.
  await expect(page.getByRole('button', { name: /Shoulder level/ })).toBeVisible()
})

test('Re-run AI keeps confirmed landmarks and can be undone', async ({ page }) => {
  await openEditor(page, { anterior: 'front.jpg' })
  await canvas(page).focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByText('Right ear lobule · Placed by hand · confirmed')).toBeVisible()
  await page.getByRole('button', { name: 'Re-run AI' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Re-run AI' }).click()
  await expect(page.getByText('Unconfirmed landmarks updated.')).toBeVisible()
  await showLandmarks(page)
  await expect(row(page, 'Right ear lobule')).toContainText('Placed by hand · confirmed')
  await expect(row(page, 'Left ear lobule')).toContainText('AI 95 % · to review')
  await page.getByRole('button', { name: 'Undo' }).click()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(row(page, 'Right ear lobule')).toContainText('AI 95 % · to review')
})

test('confirm all AI points leaves the estimates to review', async ({ page }) => {
  await openEditor(page, { anterior: 'front.jpg' })
  await page.getByRole('button', { name: 'Confirm all AI points (8)' }).click()
  await expect(page.getByRole('button', { name: /Confirm all AI points/ })).toHaveCount(0)
  await expect(page.getByRole('tab', { name: /Front/ })).toContainText('4 to review')
  await showLandmarks(page)
  await expect(row(page, 'Left patella centre')).toContainText('AI 95 % · confirmed')
  await expect(row(page, 'Left tibial tuberosity')).toContainText('Estimated · to review')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(row(page, 'Left patella centre')).toContainText('to review')
})

test('scale and vertical reference tools', async ({ page }) => {
  await openEditor(page, { anterior: 'front.jpg' })
  await expect(page.getByRole('button', { name: /Head plumb-line offset/ })).toContainText(
    'Calibrate to measure',
  )
  // Measured on every tap: on phones the page can scroll when a menu closes.
  const at = async (fx: number, fy: number) => {
    const box = (await canvas(page).boundingBox())!
    await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy)
  }

  await page.getByRole('button', { name: 'Tools' }).click()
  await page.getByRole('menuitem', { name: 'Two points a known distance apart' }).click()
  await at(0.5, 0.2)
  await at(0.5, 0.8)
  await page.getByLabel('Distance between the points').fill('100')
  await page.getByRole('button', { name: 'Set scale' }).click()
  await expect(page.getByRole('button', { name: /Head plumb-line offset/ })).not.toContainText(
    'Calibrate to measure',
  )

  await page.getByRole('button', { name: 'Tools' }).click()
  await page.getByRole('menuitem', { name: 'Vertical reference' }).click()
  await at(0.4, 0.8)
  await at(0.43, 0.2)
  await expect(page.getByText(/This corrects the camera roll by \d+\.\d°/)).toBeVisible()
  await page.getByRole('button', { name: 'Apply' }).click()
  await page.getByRole('button', { name: 'Tools' }).click()
  await expect(page.getByRole('menuitem', { name: 'Reset the roll correction' })).toBeVisible()
  await page.keyboard.press('Escape')
})

test('one tap on a touch screen is one tool point', async ({ page }, testInfo) => {
  test.skip(!testInfo.project.use.hasTouch, 'Needs a touch screen')
  await openEditor(page, { anterior: 'front.jpg' })
  await page.getByRole('button', { name: 'Tools' }).click()
  await page.getByRole('menuitem', { name: 'Vertical reference' }).click()
  // Measure once the tool's steps show (on phones they sit under the photo) and it's on screen.
  await expect(page.getByText(/\(0 of 2\)/)).toBeVisible()
  await canvas(page).scrollIntoViewIfNeeded()
  const box = (await canvas(page).boundingBox())!
  await page.touchscreen.tap(box.x + box.width * 0.4, box.y + box.height * 0.8)
  await expect(page.getByText(/\(1 of 2\)/)).toBeVisible()
  await page.touchscreen.tap(box.x + box.width * 0.42, box.y + box.height * 0.2)
  await expect(page.getByText(/This corrects the camera roll by/)).toBeVisible()
})

test('guided placement on the heel close-up', async ({ page }) => {
  await openEditor(page, { posterior_feet: 'heels.jpg' })
  await page.getByRole('button', { name: 'Guided placement (8)' }).click()
  await expect(page.getByText('Step 1 of 8: Right calf midline.')).toBeVisible()
  const box = (await canvas(page, 'Heels (close-up)').boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.getByText('Step 2 of 8: Right Achilles midpoint.')).toBeVisible()
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(page.getByText('Step 3 of 8: Right Achilles insertion.')).toBeVisible()
  await page.getByRole('button', { name: 'Stop' }).click()
  await showLandmarks(page)
  await expect(row(page, 'Right calf midline')).toContainText('Placed by hand · confirmed')
  await expect(row(page, 'Right Achilles midpoint')).toContainText('Estimated · to review')
})

test('place and remove an optional landmark', async ({ page }) => {
  await openEditor(page, { lateral_right: 'side.jpg' })
  await showLandmarks(page)
  await expect(row(page, 'ASIS (optional)')).toContainText('Not placed')
  await page.getByRole('button', { name: 'Place ASIS', exact: true }).click()
  const box = (await canvas(page, 'Right side').boundingBox())!
  await page.mouse.click(box.x + box.width * 0.55, box.y + box.height * 0.5)
  await expect(row(page, 'ASIS (optional)')).toContainText('Placed by hand · confirmed')
  await page.getByRole('button', { name: 'Remove ASIS', exact: true }).click()
  await expect(row(page, 'ASIS (optional)')).toContainText('Not placed')
  // The facing direction can be flipped from the tools.
  await page.getByRole('button', { name: 'Tools' }).click()
  await expect(page.getByRole('menuitem', { name: /Flip facing direction/ })).toContainText(
    'faces image-right',
  )
})

test('phones edit landmarks, with Confirm under the photo @phone', async ({ page }) => {
  await openEditor(page, { anterior: 'front.jpg' })
  await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Confirm all AI points (8)' })).toBeVisible()
  await showLandmarks(page)
  await expect(row(page, 'Right ear lobule')).toContainText('AI 95 % · to review')
  // Selecting a point shows its Confirm right under the photo, on screen.
  await row(page, 'Right ear lobule')
    .getByRole('button', { name: /^Right ear lobule/ })
    .click()
  const confirm = page.getByRole('button', { name: 'Confirm', exact: true })
  await expect(confirm).toBeInViewport()
  const photo = (await canvas(page).boundingBox())!
  expect((await confirm.boundingBox())!.y).toBeGreaterThan(photo.y + photo.height)
  await confirm.click()
  await expect(row(page, 'Right ear lobule')).toContainText('confirmed')
})
