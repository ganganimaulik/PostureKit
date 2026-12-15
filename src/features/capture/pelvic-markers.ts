import { distance, type Point } from '@/core'

// Two separate, similarly sized magenta dots, confined to the near hip region.
// Reject ambiguous colours/shapes rather than guessing a pair from clothing.
export function markerCentres({
  width,
  height,
  data,
}: Pick<ImageData, 'width' | 'height' | 'data'>): Point[] {
  const mask = new Uint8Array(width * height)
  for (let i = 0; i < mask.length; i++) {
    const r = data[4 * i]!,
      g = data[4 * i + 1]!,
      b = data[4 * i + 2]!
    if (r > 140 && b > 110 && Math.min(r, b) - g > 65 && Math.abs(r - b) < 95) mask[i] = 1
  }
  const blobs = []
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue
    let left = width,
      right = 0,
      top = height,
      bottom = 0,
      xSum = 0,
      ySum = 0
    const queue = [i]
    mask[i] = 0
    for (let j = 0; j < queue.length; j++) {
      const n = queue[j]!,
        x = n % width,
        y = Math.floor(n / width)
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
      xSum += x
      ySum += y
      for (const next of [x > 0 ? n - 1 : -1, x < width - 1 ? n + 1 : -1, n - width, n + width]) {
        if (mask[next]) {
          mask[next] = 0
          queue.push(next)
        }
      }
    }
    const w = right - left + 1,
      h = bottom - top + 1,
      area = queue.length
    if (area < 9) continue
    if (
      left === 0 ||
      right === width - 1 ||
      top === 0 ||
      bottom === height - 1 ||
      Math.max(w, h) > Math.min(w, h) * 1.8 ||
      area < w * h * 0.5
    )
      return []
    blobs.push({ x: xSum / area, y: ySum / area, area, diameter: Math.max(w, h) })
    if (blobs.length > 2) return []
  }
  const [a, b] = blobs
  if (
    !a ||
    !b ||
    Math.max(a.area, b.area) > 3 * Math.min(a.area, b.area) ||
    Math.abs(a.x - b.x) < 2 * Math.max(a.diameter, b.diameter)
  )
    return []
  return blobs.map(({ x, y }) => ({ x, y })).sort((a, b) => a.x - b.x)
}

export function findPelvicMarkers(canvas: HTMLCanvasElement, hip: Point, shoulder: Point): Point[] {
  const span = distance(hip, shoulder)
  const x = Math.max(0, Math.floor(hip.x - span * 0.5)),
    y = Math.max(0, Math.floor(hip.y - span * 0.48))
  const width = Math.min(canvas.width - x, Math.ceil(span)),
    height = Math.min(canvas.height - y, Math.ceil(span * 0.72))
  const context = canvas.getContext('2d')
  if (!context || width < 10 || height < 5) return []
  return markerCentres(context.getImageData(x, y, width, height)).map((p) => ({
    x: p.x + x,
    y: p.y + y,
  }))
}
