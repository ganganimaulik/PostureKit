import type { Page } from '@playwright/test'

/** A synthetic JPEG drawn by the browser (the fake estimator ignores the content). */
export async function makeJpeg(page: Page, width: number, height: number): Promise<Buffer> {
  const dataUrl = await page.evaluate(
    ([w, h]) => {
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const context = canvas.getContext('2d')
      if (!context) throw new Error('no canvas')
      const gradient = context.createLinearGradient(0, 0, w, h)
      gradient.addColorStop(0, '#dde3ea')
      gradient.addColorStop(1, '#8a99a8')
      context.fillStyle = gradient
      context.fillRect(0, 0, w, h)
      context.fillStyle = '#334155'
      context.fillRect(w * 0.4, h * 0.15, w * 0.2, h * 0.7)
      return canvas.toDataURL('image/jpeg', 0.9)
    },
    [width, height] as const,
  )
  return Buffer.from(dataUrl.split(',')[1] ?? '', 'base64')
}

/** Inserts an EXIF APP1 segment with the given orientation right after the JPEG's SOI marker. */
export function withExifOrientation(jpeg: Buffer, orientation: number): Buffer {
  const app1 = Buffer.from([
    0xff,
    0xe1,
    0x00,
    0x22, // APP1, length 34
    0x45,
    0x78,
    0x69,
    0x66,
    0x00,
    0x00, // "Exif\0\0"
    0x4d,
    0x4d,
    0x00,
    0x2a,
    0x00,
    0x00,
    0x00,
    0x08, // big-endian TIFF header, IFD0 at 8
    0x00,
    0x01, // one entry
    0x01,
    0x12,
    0x00,
    0x03,
    0x00,
    0x00,
    0x00,
    0x01,
    0x00,
    orientation,
    0x00,
    0x00, // Orientation
    0x00,
    0x00,
    0x00,
    0x00, // no next IFD
  ])
  return Buffer.concat([jpeg.subarray(0, 2), app1, jpeg.subarray(2)])
}
