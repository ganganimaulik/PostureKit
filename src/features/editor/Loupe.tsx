import { useEffect, useRef } from 'react'
import { useStore } from 'zustand'
import type { ImageSize } from '@/core'
import { COLOUR } from './drawing'
import type { EditorStore } from './store'
import { toScreen, type Viewport } from './viewport'

/** On-screen diameter in px. */
const DIAMETER = 132
/** 3× the current zoom (docs/SPEC.md §9). */
const MAGNIFICATION = 3
/** Gap between the finger and the loupe, so the finger doesn't hide what it shows. */
const OFFSET = 56

/**
 * The magnifier shown while a landmark is dragged: the photo around the point at 3× the
 * current zoom, above the finger (below it near the top edge).
 */
export function Loupe({
  store,
  bitmap,
  viewport,
  container,
}: {
  store: EditorStore
  bitmap: ImageBitmap
  viewport: Viewport | null
  container: ImageSize | null
}) {
  const live = useStore(store, (s) => s.live)
  const canvas = useRef<HTMLCanvasElement>(null)
  const ratio = typeof window === 'undefined' ? 1 : Math.min(2, window.devicePixelRatio || 1)

  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (!context || !live || !viewport) return
    const size = DIAMETER * ratio
    const half = DIAMETER / 2 / (viewport.scale * MAGNIFICATION)
    context.save()
    context.clearRect(0, 0, size, size)
    context.beginPath()
    context.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2)
    context.clip()
    context.fillStyle = '#0f172a'
    context.fillRect(0, 0, size, size)
    context.imageSmoothingQuality = 'high'
    context.drawImage(
      bitmap,
      live.point.x - half,
      live.point.y - half,
      half * 2,
      half * 2,
      0,
      0,
      size,
      size,
    )
    context.strokeStyle = COLOUR.selection
    context.lineWidth = 1.5 * ratio
    context.beginPath()
    context.moveTo(size / 2, size / 2 - 14 * ratio)
    context.lineTo(size / 2, size / 2 + 14 * ratio)
    context.moveTo(size / 2 - 14 * ratio, size / 2)
    context.lineTo(size / 2 + 14 * ratio, size / 2)
    context.stroke()
    context.restore()
  }, [bitmap, live, viewport, ratio])

  if (!live || !viewport || !container) return null
  const point = toScreen(viewport, live.point)
  const left = Math.min(container.width - DIAMETER - 4, Math.max(4, point.x - DIAMETER / 2))
  const above = point.y - OFFSET - DIAMETER
  const top = above >= 4 ? above : Math.min(container.height - DIAMETER - 4, point.y + OFFSET)
  return (
    <canvas
      ref={canvas}
      width={DIAMETER * ratio}
      height={DIAMETER * ratio}
      aria-hidden
      className="pointer-events-none absolute rounded-full border-2 border-white shadow-lg"
      style={{ left, top, width: DIAMETER, height: DIAMETER }}
    />
  )
}
