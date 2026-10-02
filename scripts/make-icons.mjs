// Renders the app icons in public/ from one SVG design (docs/SPEC.md §11: installable PWA).
// Run once after changing the design: `node scripts/make-icons.mjs`. Uses Playwright's Chromium.

import { writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'

// Glyph: lucide "person-standing" (ISC licence), drawn on a 24 × 24 grid.
const GLYPH = `
  <circle cx="12" cy="5" r="1" />
  <path d="m9 20 3-6 3 6" />
  <path d="m6 8 6 2 6-2" />
  <path d="M12 10v4" />`

const INK = '#171717'

/**
 * `inset` is the share of the icon the glyph's 24-unit grid spans. Maskable and Apple icons are
 * full-bleed squares the platform crops (maskable keeps a centre circle of 80 % safe), the others
 * a rounded square like the favicon.
 *
 * @param {{ size: number, rounded: boolean, inset: number }} icon
 */
function svg({ size, rounded, inset }) {
  const radius = rounded ? size * 0.22 : 0
  const scale = (size * inset) / 24
  const offset = (size - 24 * scale) / 2
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${radius}" fill="${INK}" />
  <g transform="translate(${offset} ${offset}) scale(${scale})" fill="none" stroke="#fff"
     stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${GLYPH}</g>
</svg>`
}

const ICONS = [
  { file: 'pwa-192x192.png', size: 192, rounded: true, inset: 0.75 },
  { file: 'pwa-512x512.png', size: 512, rounded: true, inset: 0.75 },
  { file: 'maskable-512x512.png', size: 512, rounded: false, inset: 0.6 },
  { file: 'apple-touch-icon.png', size: 180, rounded: false, inset: 0.7 },
]

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  for (const icon of ICONS) {
    await page.setViewportSize({ width: icon.size, height: icon.size })
    await page.setContent(
      `<html><body style="margin:0;background:transparent">${svg(icon)}</body></html>`,
    )
    const png = await page.locator('svg').screenshot({ omitBackground: true })
    await writeFile(new URL(`../public/${icon.file}`, import.meta.url), png)
    console.log(`public/${icon.file}`)
  }
} finally {
  await browser.close()
}
