import Konva from 'konva'
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Circle,
  Group,
  Image as KonvaImage,
  Layer,
  Line,
  Rect,
  RegularPolygon,
  Shape,
  Stage,
  Text,
} from 'react-konva'
import { useStore } from 'zustand'
import type {
  GuideLine,
  ImageSize,
  Landmark,
  MeasurementShapes,
  OverlayArc,
  Point,
  Status,
} from '@/core'
import { COLOUR, SIZE, STATUS_COLOUR } from './drawing'
import type { Box, LabelLayout } from './label-layout'
import { MARKER, markerKind } from './markers'
import type { EditorStore } from './store'
import { scaleLimits, toImage, toScreen, zoomAt, type Viewport } from './viewport'

// A second finger must still reach the stage while a point is being dragged (pinch zoom).
Konva.hitOnDragEnabled = true

if (import.meta.env.MODE === 'e2e' || import.meta.env.MODE === 'photos') {
  // Lets Playwright find landmarks on the canvas: window.__konva.stages[0].findOne('#landmark-C7').
  ;(window as Window & { __konva?: typeof Konva }).__konva = Konva
}

export interface Figure {
  shapes: MeasurementShapes
  status: Status
}

export interface CanvasGuides {
  grid: readonly GuideLine[]
  references: readonly GuideLine[]
  plumb: GuideLine | null
  figures: readonly Figure[]
  /** The figure picked in the measurements panel; the others fade. */
  highlightKey: string | null
  /** Tool taps so far. */
  toolPoints: readonly Point[]
  /** Where the value and landmark-name labels go (label-layout.ts). */
  labels: LabelLayout
}

interface EditorCanvasProps {
  store: EditorStore
  bitmap: ImageBitmap
  size: ImageSize
  viewport: Viewport | null
  onViewport: (next: Viewport) => void
  onContainer: (size: ImageSize) => void
  guides: CanvasGuides
  highlightIds: ReadonlySet<string>
  /** Landmarks can be dragged. */
  editable: boolean
  /** Taps go to the active tool: landmarks can't be picked or dragged. */
  toolActive: boolean
  /** Space is held: drags pan the photo. */
  panMode: boolean
  onTap: (point: Point) => void
  plumbDraggable: boolean
  onPlumb: (point: Point, done: boolean) => void
  className?: string
  children?: React.ReactNode
}

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value))

/** A click this soon after a touch tap is the browser's emulated one. */
const EMULATED_CLICK_MS = 700

const radians = (deg: number) => (deg * Math.PI) / 180

function ArcStroke({
  arc,
  radius,
  colour,
  width,
}: {
  arc: OverlayArc
  radius: number
  colour: string
  width: number
}) {
  return (
    <Shape
      listening={false}
      perfectDrawEnabled={false}
      stroke={colour}
      strokeWidth={width}
      sceneFunc={(context, shape) => {
        context.beginPath()
        context.arc(
          arc.center.x,
          arc.center.y,
          radius,
          radians(arc.startDeg),
          radians(arc.startDeg + arc.sweepDeg),
        )
        context.strokeShape(shape)
      }}
    />
  )
}

function FigureView({
  figure,
  box,
  scale,
  faded,
  highlighted,
}: {
  figure: Figure
  box: Box | undefined
  scale: number
  faded: boolean
  highlighted: boolean
}) {
  const { shapes, status } = figure
  const colour = highlighted ? COLOUR.highlight : COLOUR.line
  const dash = SIZE.dash.map((d) => d / scale)
  const fontSize = SIZE.label / scale
  return (
    <Group opacity={faded ? 0.3 : 1} listening={false}>
      {shapes.segments.map((segment, index) => {
        const points = [segment.from.x, segment.from.y, segment.to.x, segment.to.y]
        const segmentDash = segment.kind === 'reference' ? dash : undefined
        return (
          <Fragment key={index}>
            <Line
              points={points}
              stroke={COLOUR.outline}
              strokeWidth={SIZE.outline / scale}
              dash={segmentDash}
              lineCap="round"
              perfectDrawEnabled={false}
            />
            <Line
              points={points}
              stroke={colour}
              strokeWidth={(highlighted ? 3 : SIZE.line) / scale}
              dash={segmentDash}
              lineCap="round"
              perfectDrawEnabled={false}
            />
          </Fragment>
        )
      })}
      {shapes.arc && (
        <>
          <ArcStroke
            arc={shapes.arc}
            radius={SIZE.arc / scale}
            colour={COLOUR.outline}
            width={SIZE.outline / scale}
          />
          <ArcStroke
            arc={shapes.arc}
            radius={SIZE.arc / scale}
            colour={colour}
            width={SIZE.line / scale}
          />
        </>
      )}
      {box && (
        <>
          <Rect
            {...box}
            cornerRadius={3 / scale}
            fill={STATUS_COLOUR[status]}
            stroke={highlighted ? COLOUR.highlight : undefined}
            strokeWidth={1.5 / scale}
            perfectDrawEnabled={false}
          />
          <Text
            x={box.x}
            y={box.y + (box.height - fontSize) / 2}
            width={box.width}
            align="center"
            text={shapes.label.text}
            fontSize={fontSize}
            fontStyle="600"
            fill="#ffffff"
            perfectDrawEnabled={false}
          />
        </>
      )}
    </Group>
  )
}

function Marker({ landmark, scale }: { landmark: Landmark; scale: number }) {
  const kind = markerKind(landmark)
  const { color } = MARKER[kind]
  const r = SIZE.point / scale
  const stroke = {
    stroke: '#ffffff',
    strokeWidth: 1.75 / scale,
    perfectDrawEnabled: false,
    listening: false,
  }
  if (kind === 'estimated') {
    return <RegularPolygon sides={4} radius={r * 1.15} fill={color} {...stroke} />
  }
  if (kind === 'confirmed') {
    return (
      <>
        <Circle radius={r} fill={color} {...stroke} />
        <Circle radius={r * 0.38} fill="#ffffff" listening={false} perfectDrawEnabled={false} />
      </>
    )
  }
  return <Circle radius={r} fill={color} {...stroke} />
}

interface PointsProps {
  store: EditorStore
  scale: number
  viewport: React.RefObject<Viewport | null>
  size: ImageSize
  draggable: boolean
  highlightIds: ReadonlySet<string>
  cancelled: React.RefObject<boolean>
}

function LandmarkPoints({
  store,
  scale,
  viewport,
  size,
  draggable,
  highlightIds,
  cancelled,
}: PointsProps) {
  const landmarks = useStore(store, (s) => s.landmarks)
  const selectedId = useStore(store, (s) => s.selectedId)
  const frame = useRef(0)

  // Keeps a dragged point on the photo; positions here are absolute (screen) px.
  const bound = (pos: Point): Point => {
    const vp = viewport.current
    if (!vp) return pos
    const p = toImage(vp, pos)
    return toScreen(vp, { x: clamp(p.x, size.width), y: clamp(p.y, size.height) })
  }

  return landmarks.map((landmark) => {
    const selected = landmark.id === selectedId
    const highlighted = highlightIds.has(landmark.id)
    return (
      <Group
        key={landmark.id}
        id={`landmark-${landmark.id}`}
        name="landmark"
        x={landmark.x}
        y={landmark.y}
        draggable={draggable}
        dragBoundFunc={bound}
        onMouseDown={() => store.getState().select(landmark.id)}
        onTouchStart={() => store.getState().select(landmark.id)}
        onDragStart={() => {
          cancelled.current = false
          store.getState().select(landmark.id)
        }}
        onDragMove={(event) => {
          const node = event.target
          cancelAnimationFrame(frame.current)
          frame.current = requestAnimationFrame(() =>
            store.getState().drag(landmark.id, node.position()),
          )
        }}
        onDragEnd={(event) => {
          cancelAnimationFrame(frame.current)
          const node = event.target
          const state = store.getState()
          if (cancelled.current) {
            state.cancelDrag()
          } else {
            state.move(landmark.id, node.position())
          }
          // Put the node where the store has it (react-konva only resets changed props).
          const placed = store.getState().landmarks.find((l) => l.id === landmark.id)
          if (placed) node.position({ x: placed.x, y: placed.y })
        }}
        onMouseEnter={(event) => {
          const container = event.target.getStage()?.container()
          if (container && draggable) container.style.cursor = 'grab'
        }}
        onMouseLeave={(event) => {
          const container = event.target.getStage()?.container()
          if (container) container.style.cursor = ''
        }}
      >
        <Circle radius={SIZE.hit / scale} fill="#000000" opacity={0} perfectDrawEnabled={false} />
        {(selected || highlighted) && (
          <Circle
            radius={SIZE.selection / scale}
            stroke={COLOUR.selection}
            strokeWidth={(selected ? 3 : 2) / scale}
            dash={selected ? undefined : [4 / scale, 3 / scale]}
            listening={false}
            perfectDrawEnabled={false}
          />
        )}
        <Marker landmark={landmark} scale={scale} />
      </Group>
    )
  })
}

/**
 * The editor's Konva stage (docs/SPEC.md §9): the photo (static layer), the guides (not
 * listening) and the landmarks. Wheel or pinch to zoom; drag the background (or hold space) to
 * pan. Points and labels keep their on-screen size at any zoom.
 */
export function EditorCanvas({
  store,
  bitmap,
  size,
  viewport,
  onViewport,
  onContainer,
  guides,
  highlightIds,
  editable,
  toolActive,
  panMode,
  onTap,
  plumbDraggable,
  onPlumb,
  className,
  children,
}: EditorCanvasProps) {
  const container = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<ImageSize | null>(null)
  const viewportRef = useRef<Viewport | null>(viewport)
  const pinch = useRef<{ distance: number; centre: Point } | null>(null)
  const cancelled = useRef(false)
  /** When the last touch tap happened: the browser follows it with an emulated click. */
  const lastTouchTap = useRef(Number.NEGATIVE_INFINITY)
  const [plumbDragging, setPlumbDragging] = useState(false)

  useLayoutEffect(() => {
    viewportRef.current = viewport
  })

  useEffect(() => {
    const element = container.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const next = {
        width: Math.round(entry.contentRect.width),
        height: Math.round(entry.contentRect.height),
      }
      setBox(next)
      onContainer(next)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [onContainer])

  const limits = box ? scaleLimits(box, size) : { min: 0.01, max: 8 }
  const scale = viewport?.scale ?? 1

  const pointerImage = (stage: Konva.Stage | null): Point | null => {
    const pointer = stage?.getPointerPosition()
    const vp = viewportRef.current
    return pointer && vp ? toImage(vp, pointer) : null
  }

  /** A tap or click on the photo itself, not on a landmark. */
  const tap = (event: Konva.KonvaEventObject<Event>) => {
    const stage = event.target.getStage()
    if (event.target !== stage) return
    const point = pointerImage(stage)
    if (point && point.x >= 0 && point.y >= 0 && point.x <= size.width && point.y <= size.height) {
      onTap(point)
    }
  }

  const plumbEnd = (stage: Konva.Stage | null) => {
    if (!plumbDragging) return
    setPlumbDragging(false)
    const point = pointerImage(stage)
    if (point) onPlumb(point, true)
  }

  return (
    <div ref={container} className={className}>
      {box && viewport && (
        <Stage
          width={box.width}
          height={box.height}
          scaleX={viewport.scale}
          scaleY={viewport.scale}
          x={viewport.x}
          y={viewport.y}
          draggable={!plumbDragging}
          onDragMove={(event) => {
            const stage = event.target
            if (stage !== stage.getStage()) return
            onViewport({ scale: viewport.scale, x: stage.x(), y: stage.y() })
          }}
          onDragEnd={(event) => {
            const stage = event.target
            if (stage !== stage.getStage()) return
            onViewport({ scale: viewport.scale, x: stage.x(), y: stage.y() })
          }}
          onWheel={(event) => {
            event.evt.preventDefault()
            const pointer = event.target.getStage()?.getPointerPosition()
            if (!pointer) return
            onViewport(zoomAt(viewport, Math.exp(-event.evt.deltaY * 0.0015), pointer, limits))
          }}
          onTouchMove={(event) => {
            const stage = event.target.getStage()
            const touches = stage?.getPointersPositions() ?? []
            if (plumbDragging && touches.length === 1) {
              const point = pointerImage(stage)
              if (point) onPlumb(point, false)
              return
            }
            const [a, b] = touches
            if (!stage || !a || !b || touches.length !== 2) return
            event.evt.preventDefault()
            // A second finger means pinch: stop any drag without moving the point.
            for (const node of stage.find('.landmark')) {
              if (node.isDragging()) {
                cancelled.current = true
                node.stopDrag()
              }
            }
            if (stage.isDragging()) stage.stopDrag()
            const centre = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
            const distance = Math.hypot(a.x - b.x, a.y - b.y)
            const last = pinch.current
            pinch.current = { distance, centre }
            const vp = viewportRef.current
            if (!last || !vp || last.distance === 0) return
            const zoomed = zoomAt(vp, distance / last.distance, centre, limits)
            onViewport({
              scale: zoomed.scale,
              x: zoomed.x + centre.x - last.centre.x,
              y: zoomed.y + centre.y - last.centre.y,
            })
          }}
          onTouchEnd={(event) => {
            pinch.current = null
            plumbEnd(event.target.getStage())
          }}
          onMouseMove={(event) => {
            if (!plumbDragging) return
            const point = pointerImage(event.target.getStage())
            if (point) onPlumb(point, false)
          }}
          onMouseUp={(event) => plumbEnd(event.target.getStage())}
          onClick={(event) => {
            // Mobile browsers send a mouse click after a tap; the tap already counted.
            if (performance.now() - lastTouchTap.current < EMULATED_CLICK_MS) return
            tap(event)
          }}
          onTap={(event) => {
            lastTouchTap.current = performance.now()
            tap(event)
          }}
        >
          <Layer listening={false}>
            <KonvaImage
              image={bitmap}
              width={size.width}
              height={size.height}
              perfectDrawEnabled={false}
            />
          </Layer>
          <Layer listening={false}>
            <Group clipX={0} clipY={0} clipWidth={size.width} clipHeight={size.height}>
              {guides.grid.map((line, index) => (
                <Line
                  key={index}
                  points={[line.from.x, line.from.y, line.to.x, line.to.y]}
                  stroke={COLOUR.guide}
                  strokeWidth={1 / scale}
                  perfectDrawEnabled={false}
                />
              ))}
              {guides.references.map((line, index) => (
                <Line
                  key={index}
                  points={[line.from.x, line.from.y, line.to.x, line.to.y]}
                  stroke={COLOUR.reference}
                  strokeWidth={1.5 / scale}
                  dash={SIZE.dash.map((d) => d / scale)}
                  perfectDrawEnabled={false}
                />
              ))}
              {guides.plumb && (
                <Line
                  points={[
                    guides.plumb.from.x,
                    guides.plumb.from.y,
                    guides.plumb.to.x,
                    guides.plumb.to.y,
                  ]}
                  stroke={COLOUR.plumb}
                  strokeWidth={(plumbDragging ? 3 : 2) / scale}
                  dash={[10 / scale, 4 / scale, 2 / scale, 4 / scale]}
                  perfectDrawEnabled={false}
                />
              )}
              {guides.figures.map((figure) => (
                <FigureView
                  key={figure.shapes.key}
                  figure={figure}
                  box={guides.labels.values.get(figure.shapes.key)}
                  scale={scale}
                  highlighted={figure.shapes.key === guides.highlightKey}
                  faded={guides.highlightKey !== null && figure.shapes.key !== guides.highlightKey}
                />
              ))}
              {[...guides.labels.names].map(([id, box]) => (
                <Text
                  key={id}
                  x={box.x}
                  y={box.y}
                  text={id}
                  fontSize={SIZE.pointLabel / scale}
                  fontStyle="600"
                  fill="#ffffff"
                  stroke={COLOUR.outline}
                  strokeWidth={3 / scale}
                  fillAfterStrokeEnabled
                  perfectDrawEnabled={false}
                />
              ))}
              {guides.toolPoints.length > 1 && (
                <Line
                  points={guides.toolPoints.flatMap((p) => [p.x, p.y])}
                  stroke={COLOUR.tool}
                  strokeWidth={2 / scale}
                  dash={SIZE.dash.map((d) => d / scale)}
                  perfectDrawEnabled={false}
                />
              )}
              {guides.toolPoints.map((p, index) => (
                <Circle
                  key={index}
                  x={p.x}
                  y={p.y}
                  radius={6 / scale}
                  fill={COLOUR.tool}
                  stroke={COLOUR.outline}
                  strokeWidth={1.5 / scale}
                  perfectDrawEnabled={false}
                />
              ))}
            </Group>
          </Layer>
          <Layer>
            {guides.plumb && plumbDraggable && (
              <Line
                points={[
                  guides.plumb.from.x,
                  guides.plumb.from.y,
                  guides.plumb.to.x,
                  guides.plumb.to.y,
                ]}
                stroke="#000000"
                opacity={0}
                hitStrokeWidth={24 / scale}
                onMouseDown={(event) => {
                  event.cancelBubble = true
                  setPlumbDragging(true)
                }}
                onTouchStart={(event) => {
                  event.cancelBubble = true
                  setPlumbDragging(true)
                }}
                onMouseEnter={(event) => {
                  const element = event.target.getStage()?.container()
                  if (element) element.style.cursor = 'ew-resize'
                }}
                onMouseLeave={(event) => {
                  const element = event.target.getStage()?.container()
                  if (element) element.style.cursor = ''
                }}
              />
            )}
            <Group listening={!toolActive && !panMode}>
              <LandmarkPoints
                store={store}
                scale={scale}
                viewport={viewportRef}
                size={size}
                draggable={editable && !toolActive && !panMode}
                highlightIds={highlightIds}
                cancelled={cancelled}
              />
            </Group>
          </Layer>
        </Stage>
      )}
      {children}
    </div>
  )
}
