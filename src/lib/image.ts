// Image helpers that need the DOM (canvas, createImageBitmap). Photo normalisation for capture
// arrives with M3.

export const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const
export const LOGO_MAX_PX = 600

export class UnsupportedImageError extends Error {
  override name = 'UnsupportedImageError'
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not encode the image.'))),
      type,
      quality,
    )
  })
}

/**
 * Clinic logo for report headers: at most 600 px on the long edge, re-encoded as PNG (keeps
 * transparency, and react-pdf can't embed WebP). HEIC and other formats are rejected.
 */
export async function normalizeLogo(file: Blob): Promise<Blob> {
  if (!(LOGO_TYPES as readonly string[]).includes(file.type)) {
    throw new UnsupportedImageError('Use a PNG, JPEG or WebP image for the logo.')
  }
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new UnsupportedImageError('This image could not be read. Try a PNG or JPEG file.')
  })
  const scale = Math.min(1, LOGO_MAX_PX / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas is not available.')
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvasToBlob(canvas, 'image/png')
}
