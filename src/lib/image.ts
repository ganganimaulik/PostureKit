// Image helpers that need the DOM (canvas, createImageBitmap).

export const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const
export const LOGO_MAX_PX = 600

/** docs/SPEC.md §6: every photo is stored as JPEG (quality 0.9), at most 2560 px on the long edge. */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const PHOTO_MAX_PX = 2560
export const PHOTO_JPEG_QUALITY = 0.9

export class UnsupportedImageError extends Error {
  override name = 'UnsupportedImageError'
}

export const HEIC_MESSAGE =
  "HEIC photos can't be used. On iPhone or iPad set Settings → Camera → Formats → Most Compatible, or upload a JPEG instead."

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not encode the image.'))),
      type,
      quality,
    )
  })
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas is not available.')
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  return context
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
  context2d(canvas).drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvasToBlob(canvas, 'image/png')
}

const EXTENSION_TYPES: Readonly<Record<string, string>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
}

/** The file's type, falling back to its extension (some sources leave the type empty). */
export function photoType(file: Blob): string {
  if (file.type) return file.type.toLowerCase()
  const name = 'name' in file && typeof file.name === 'string' ? file.name : ''
  return EXTENSION_TYPES[name.split('.').pop()?.toLowerCase() ?? ''] ?? ''
}

/** Rejects anything but JPEG, PNG and WebP, with a specific message for HEIC. */
export function assertPhotoType(file: Blob): void {
  const type = photoType(file)
  if (type === 'image/heic' || type === 'image/heif') throw new UnsupportedImageError(HEIC_MESSAGE)
  if (!(PHOTO_TYPES as readonly string[]).includes(type)) {
    throw new UnsupportedImageError('Use a JPEG, PNG or WebP photo.')
  }
}

async function decodeWithImageElement(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * Decodes with the EXIF orientation applied. Browsers that reject the option, or lack
 * createImageBitmap, fall back to an <img>, which applies EXIF orientation by default.
 */
async function decodePhoto(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    try {
      return await decodeWithImageElement(file)
    } catch {
      throw new UnsupportedImageError('This photo could not be read. Try a JPEG or PNG file.')
    }
  }
}

export interface NormalizedPhoto {
  /** JPEG, ready to store. */
  blob: Blob
  width: number
  height: number
  /** The same pixels, for pose detection, so landmark coordinates match the stored image. */
  canvas: HTMLCanvasElement
}

/**
 * docs/SPEC.md §6: decode with EXIF rotation applied, downscale to at most 2560 px on the long
 * edge, re-encode as JPEG (quality 0.9). All landmark coordinates refer to this image.
 */
export async function normalizePhoto(source: Blob | HTMLCanvasElement): Promise<NormalizedPhoto> {
  let image: ImageBitmap | HTMLImageElement | HTMLCanvasElement
  if (source instanceof Blob) {
    assertPhotoType(source)
    image = await decodePhoto(source)
  } else {
    image = source
  }
  const width = image instanceof HTMLImageElement ? image.naturalWidth : image.width
  const height = image instanceof HTMLImageElement ? image.naturalHeight : image.height
  if (!width || !height) throw new UnsupportedImageError('This photo is empty.')

  const scale = Math.min(1, PHOTO_MAX_PX / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  context2d(canvas).drawImage(image, 0, 0, canvas.width, canvas.height)
  if ('close' in image) image.close()

  const blob = await canvasToBlob(canvas, 'image/jpeg', PHOTO_JPEG_QUALITY)
  return { blob, width: canvas.width, height: canvas.height, canvas }
}

/**
 * The current video frame at native resolution by default, turned clockwise by
 * `quarterTurns` × 90° (for USB cameras mounted sideways).
 */
export function captureVideoFrame(
  video: HTMLVideoElement,
  quarterTurns = 0,
  canvas = document.createElement('canvas'),
  maxEdge = Infinity,
): HTMLCanvasElement {
  const { videoWidth: w, videoHeight: h } = video
  if (!w || !h) throw new Error('The camera is not ready yet.')
  const turns = ((quarterTurns % 4) + 4) % 4
  const scale = Math.min(1, maxEdge / Math.max(w, h))
  const width = Math.round((turns % 2 === 0 ? w : h) * scale)
  const height = Math.round((turns % 2 === 0 ? h : w) * scale)
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const context = context2d(canvas)
  context.resetTransform()
  context.translate(canvas.width / 2, canvas.height / 2)
  context.rotate((turns * Math.PI) / 2)
  const dw = turns % 2 === 0 ? width : height
  const dh = turns % 2 === 0 ? height : width
  context.drawImage(video, -dw / 2, -dh / 2, dw, dh)
  return canvas
}
