// Annotated photos for reports (docs/SPEC.md §10): the editor's drawings, from the shared shape
// factory, on an offscreen Konva stage, exported at 2× (2000 px at most on the long edge) as a
// JPEG data URL for react-pdf.

import Konva from 'konva'
import {
  computeMeasurement,
  measurementShapes,
  resultKey,
  viewMeasurements,
  type OverlayArc,
  type Point,
  type ViewInput,
} from '@/core'
import type { AssessmentView, ResultSnapshot } from '@/data'
import { COLOUR, SIZE, STATUS_COLOUR } from '@/features/editor/drawing'
import { layoutLabels } from '@/features/editor/label-layout'
import { MARKER } from '@/features/editor/markers'

/** Lines and labels a little heavier than on screen, for print. */
const PRINT = 1.35
const DISPLAY_LONG_EDGE = 1000
const EXPORT_LONG_EDGE = 2000
const JPEG_QUALITY = 0.85

export type PhotoView = AssessmentView & { width: number; height: number }

/** The photo from its IndexedDB Blob; the object URL is revoked once it has decoded. */
async function decode(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

function addLine(
  group: Konva.Group,
  from: Point,
  to: Point,
  colour: string,
  width: number,
  dash?: number[],
) {
  group.add(
    new Konva.Line({
      points: [from.x, from.y, to.x, to.y],
      stroke: colour,
      strokeWidth: width,
      dash,
      lineCap: 'round',
      perfectDrawEnabled: false,
    }),
  )
}

function addArc(
  group: Konva.Group,
  arc: OverlayArc,
  radius: number,
  colour: string,
  width: number,
) {
  const start = (arc.startDeg * Math.PI) / 180
  const end = ((arc.startDeg + arc.sweepDeg) * Math.PI) / 180
  group.add(
    new Konva.Shape({
      stroke: colour,
      strokeWidth: width,
      perfectDrawEnabled: false,
      sceneFunc: (context, shape) => {
        context.beginPath()
        context.arc(arc.center.x, arc.center.y, radius, start, end)
        context.strokeShape(shape)
      },
    }),
  )
}

/**
 * The view's photo with its landmarks and measurement drawings. Labels show the stored values,
 * so they match the report's tables.
 */
export async function annotateView(
  view: PhotoView,
  image: Blob,
  results: Readonly<Record<string, ResultSnapshot>>,
): Promise<string> {
  const { width, height } = view
  const long = Math.max(width, height)
  const display = Math.min(1, DISPLAY_LONG_EDGE / long)
  const pixelRatio = Math.min(2, EXPORT_LONG_EDGE / (long * display))
  // Sizes below are screen px; dividing by `scale` turns them into image px.
  const scale = display / PRINT

  const stage = new Konva.Stage({
    container: document.createElement('div'),
    width: Math.round(width * display),
    height: Math.round(height * display),
  })
  try {
    const layer = new Konva.Layer({ listening: false })
    stage.add(layer)
    const group = new Konva.Group({ scaleX: display, scaleY: display })
    layer.add(group)
    group.add(new Konva.Image({ image: await decode(image), width, height }))

    const input: ViewInput = {
      view: view.view,
      width,
      height,
      landmarks: view.landmarks,
      calibration: view.calibration,
    }
    const figures = viewMeasurements(view.view).flatMap(({ def, side }) => {
      const stored = results[resultKey(def.id, side)]
      if (!stored || stored.value === null) return []
      const shapes = measurementShapes(
        { ...computeMeasurement(def, side, input), value: stored.value },
        input,
      )
      return shapes ? [{ shapes, status: stored.status }] : []
    })

    const dash = SIZE.dash.map((d) => d / scale)
    for (const { shapes } of figures) {
      for (const segment of shapes.segments) {
        const segmentDash = segment.kind === 'reference' ? dash : undefined
        addLine(group, segment.from, segment.to, COLOUR.outline, SIZE.outline / scale, segmentDash)
        addLine(group, segment.from, segment.to, COLOUR.line, SIZE.line / scale, segmentDash)
      }
      if (shapes.arc) {
        addArc(group, shapes.arc, SIZE.arc / scale, COLOUR.outline, SIZE.outline / scale)
        addArc(group, shapes.arc, SIZE.arc / scale, COLOUR.line, SIZE.line / scale)
      }
    }

    for (const landmark of view.landmarks) {
      group.add(
        new Konva.Circle({
          x: landmark.x,
          y: landmark.y,
          radius: SIZE.point / scale,
          fill: MARKER.confirmed.color,
          stroke: '#ffffff',
          strokeWidth: 1.75 / scale,
        }),
        new Konva.Circle({
          x: landmark.x,
          y: landmark.y,
          radius: (SIZE.point * 0.38) / scale,
          fill: '#ffffff',
        }),
      )
    }

    const labels = layoutLabels(
      figures.map(({ shapes }) => {
        const reach = (shapes.arc ? SIZE.arc + 16 : 14) / scale
        return {
          key: shapes.key,
          text: shapes.label.text,
          at: {
            x: shapes.label.at.x + shapes.label.direction.x * reach,
            y: shapes.label.at.y + shapes.label.direction.y * reach,
          },
          direction: shapes.label.direction,
        }
      }),
      view.landmarks.map((l) => ({ id: l.id, text: '', x: l.x, y: l.y, pinned: false })),
      scale,
    )
    const fontSize = SIZE.label / scale
    for (const { shapes, status } of figures) {
      const box = labels.values.get(shapes.key)
      if (!box) continue
      group.add(
        new Konva.Rect({ ...box, cornerRadius: 3 / scale, fill: STATUS_COLOUR[status] }),
        new Konva.Text({
          x: box.x,
          y: box.y + (box.height - fontSize) / 2,
          width: box.width,
          align: 'center',
          text: shapes.label.text,
          fontSize,
          fontStyle: '600',
          fill: '#ffffff',
        }),
      )
    }

    layer.draw()
    return stage.toDataURL({ mimeType: 'image/jpeg', quality: JPEG_QUALITY, pixelRatio })
  } finally {
    stage.destroy()
  }
}

/** A Blob (the clinic logo) as a data URL, as react-pdf needs. */
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the image.'))
    reader.readAsDataURL(blob)
  })
}
