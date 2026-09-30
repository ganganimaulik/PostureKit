import { expect, test, type Page } from '@playwright/test'

// Tags: @wide runs on the desktop and tablet projects, @phone on the phone project
// (see grepInvert in playwright.config.ts). Untagged tests run everywhere.

function mainNav(page: Page) {
  return page.getByRole('navigation', { name: 'Main' })
}

function sidebarToggle(page: Page) {
  return page.locator('header').getByRole('button', { name: 'Toggle Sidebar' })
}

test('dashboard renders inside the app shell', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
  await expect(page).toHaveTitle('Dashboard · PostureKit')
})

test('unknown paths show not found', async ({ page }) => {
  await page.goto('/no-such-page')
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
})

test('the lazy assessment route loads on a direct visit', async ({ page }) => {
  await page.goto('/assessments/draft-1/analyse')
  await expect(page.getByRole('heading', { level: 1, name: 'Assessment' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Analyse/ })).toHaveAttribute('aria-current', 'step')
})

test('clinic setup is full screen and can be skipped', async ({ page }) => {
  await page.goto('/setup')
  await expect(page.getByRole('heading', { level: 1, name: 'Set up your clinic' })).toBeVisible()
  await expect(mainNav(page)).toHaveCount(0)
  await page.getByRole('link', { name: 'Skip for now' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
})

test('the sidebar navigates between pages', { tag: '@wide' }, async ({ page }) => {
  await page.goto('/')
  for (const [link, path] of [
    ['Patients', '/patients'],
    ['Settings', '/settings'],
    ['Dashboard', '/'],
  ] as const) {
    await mainNav(page).getByRole('link', { name: link }).click()
    await expect(page).toHaveURL(path)
    await expect(page.getByRole('heading', { level: 1, name: link })).toBeVisible()
  }
})

test(
  'the sidebar starts expanded on desktop and as an icon rail on tablet',
  { tag: '@wide' },
  async ({ page }, testInfo) => {
    await page.goto('/')
    const sidebar = page.locator('[data-slot="sidebar"][data-state]')
    const initial = testInfo.project.name === 'desktop' ? 'expanded' : 'collapsed'
    await expect(sidebar).toHaveAttribute('data-state', initial)

    await sidebarToggle(page).click()
    await expect(sidebar).toHaveAttribute(
      'data-state',
      initial === 'expanded' ? 'collapsed' : 'expanded',
    )
  },
)

test(
  'the sidebar opens as a sheet and closes after navigating',
  { tag: '@phone' },
  async ({ page }) => {
    await page.goto('/')
    await expect(mainNav(page)).toHaveCount(0)

    await sidebarToggle(page).click()
    await mainNav(page).getByRole('link', { name: 'Patients' }).click()
    await expect(page).toHaveURL('/patients')
    await expect(page.getByRole('heading', { level: 1, name: 'Patients' })).toBeVisible()
    await expect(mainNav(page)).toHaveCount(0)
  },
)
