import { expect, test } from '@playwright/test'
import { addSittingPhotos, newSittingAssessment } from './flows.ts'
import { addPatient, finishSetup } from './helpers.ts'

// docs/SPEC.md §11 and §15: after the first load the app works with the network off, and patient
// data never goes into Cache Storage.

test.use({ serviceWorkers: 'allow' })

test('works offline after the first load; only app files are cached @wide', async ({
  page,
  context,
}) => {
  await finishSetup(page, 'Lakeside Physio')
  // The service worker takes control on first install, once the app is precached.
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
      timeout: 30_000,
    })
    .toBe(true)
  await addPatient(page, 'Asha Rao')
  await newSittingAssessment(page)
  await addSittingPhotos(page)

  await context.setOffline(true)
  await page.goto('/patients')
  await expect(page.getByRole('link', { name: 'Asha Rao' })).toBeVisible()
  await page.getByRole('link', { name: 'Asha Rao' }).click()
  await page.getByRole('link', { name: /Sitting/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Sitting assessment' })).toBeVisible()
  await expect(page.locator('[data-view="sit_right"]').getByRole('img')).toBeVisible()
  // Lazy routes come from the precache too.
  await page.goto('/patients/new')
  await expect(page.getByLabel('Full name')).toBeVisible()
  await page.goto('/settings/ranges')
  await expect(page.getByRole('tab', { name: 'Sitting' })).toBeVisible()

  const cached = await page.evaluate(async () => {
    const paths: string[] = []
    for (const name of await caches.keys()) {
      const cache = await caches.open(name)
      for (const request of await cache.keys()) paths.push(new URL(request.url).pathname)
    }
    return paths
  })
  expect(cached).toContain('/index.html')
  for (const path of cached) {
    expect(path).toMatch(
      /^\/(assets\/|fonts\/|index\.html$|manifest\.webmanifest$|[\w-]+\.(png|svg)$)/,
    )
  }
})

test('the web app manifest makes it installable', async ({ request }) => {
  const response = await request.get('/manifest.webmanifest')
  expect(response.ok()).toBe(true)
  const manifest = (await response.json()) as {
    name: string
    display: string
    start_url: string
    icons: { src: string; sizes: string; purpose?: string }[]
  }
  expect(manifest).toMatchObject({ name: 'PostureKit', display: 'standalone', start_url: '/' })
  expect(manifest.icons.map((icon) => icon.sizes)).toEqual(
    expect.arrayContaining(['192x192', '512x512']),
  )
  expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true)
  for (const icon of manifest.icons) expect((await request.get(`/${icon.src}`)).ok()).toBe(true)
})
