import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useStore } from 'zustand'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import {
  computeMeasurement,
  evaluateResults,
  getLandmarkDefinition,
  gridSpacingPx,
  guidedSteps,
  levelCross,
  levelGrid,
  measurementById,
  measurementShapes,
  plumbLine,
  plumbOffsetThrough,
  templatePosition,
  viewMeasurements,
  type ImageSize,
  type Point,
  type ReferenceRange,
  type Sex,
  type ViewDefinition,
  type ViewInput,
} from '@/core'
import { userMessage, viewsRepo, type AssessmentView } from '@/data'
import { useMediaQuery } from '@/hooks/use-media-query'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'
import { mergeRerun } from '@/pose'
import { ContextBar } from './ContextBar'
import { EditorCanvas, type CanvasGuides, type Figure } from './EditorCanvas'
import { EditorPanel } from './EditorPanel'
import { SIZE } from './drawing'
import { EditorToolbar } from './EditorToolbar'
import { layoutLabels } from './label-layout'
import { landmarkStatus } from './landmark-status'
import { Loupe } from './Loupe'
import { useOverlaySettings } from './overlay-settings'
import { detectLandmarks } from './rerun'
import { shownLandmarks } from './store'
import { editorStoreFor, markSaving } from './store-cache'
import { SELECT, TOOL_POINTS, type Tool } from './tools'
import { useAutosave } from './use-autosave'
import { useFillHeight } from './use-fill-height'
import { useImageBitmap } from './use-image-bitmap'
import { centreOn, fitViewport, scaleLimits, zoomAt, type Viewport } from './viewport'

const NUDGE: Readonly<Record<string, Point>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
}

/**
 * The panel goes beside the canvas when there is room: desktop, and landscape tablets. Portrait
 * tablets and phones get it as a sheet under the canvas (docs/SPEC.md §9).
 */
const SIDE_PANEL_QUERY = '(min-width: 1280px), (min-width: 1024px) and (orientation: landscape)'

/** Guided placement zooms in this far past the fitted view. */
const GUIDED_ZOOM = 2.5

interface LandmarkEditorProps {
  /** The stored view; it must have a photo and its size. */
  view: AssessmentView & { width: number; height: number }
  definition: ViewDefinition
  image: Blob
  sex: Sex
  heightCm: number | null
  overrides: readonly ReferenceRange[]
  /** Phones (and finalized assessments) can look but not edit. */
  readOnly: boolean
}

/**
 * The landmark editor for one view (docs/SPEC.md §9): Konva canvas, live measurements, tools,
 * guided placement, undo/redo and autosave.
 */
export function LandmarkEditor({
  view,
  definition,
  image,
  sex,
  heightCm,
  overrides,
  readOnly,
}: LandmarkEditorProps) {
  const { width, height } = view
  const size = useMemo(() => ({ width, height }), [width, height])
  // The cache returns the same store while the stored data is its own (see store-cache.ts).
  const store = useMemo(() => editorStoreFor(view), [view])
  const saveState = useAutosave(
    store,
    async (snapshot) => {
      markSaving(view.id, snapshot)
      await viewsRepo.updateLandmarks(view.id, snapshot.landmarks, snapshot.calibration)
    },
    (error) => toast.error(userMessage(error)),
  )
  const bitmap = useImageBitmap(image)
  const sidePanel = useMediaQuery(SIDE_PANEL_QUERY)
  const phone = useIsMobile()
  const [overlays, setOverlays] = useOverlaySettings()
  const [tool, setTool] = useState<Tool>(SELECT)
  const [highlightKey, setHighlightKey] = useState<string | null>(null)
  const [box, setBox] = useState<ImageSize | null>(null)
  const [viewport, setViewport] = useState<Viewport | null>(null)
  /** Follow the container's size until the clinician zooms or pans. */
  const fitted = useRef(true)
  const [panMode, setPanMode] = useState(false)
  const [plumbLive, setPlumbLive] = useState<number | null>(null)
  const [rerunning, setRerunning] = useState(false)
  const [confirmRerun, setConfirmRerun] = useState(false)

  const landmarks = useStore(store, (s) => s.landmarks)
  const live = useStore(store, (s) => s.live)
  const calibration = useStore(store, (s) => s.calibration)
  const selectedId = useStore(store, (s) => s.selectedId)

  const shown = useMemo(() => shownLandmarks({ landmarks, live }), [landmarks, live])
  const shownCalibration = useMemo(
    () => (plumbLive === null ? calibration : { ...calibration, plumbOffsetPx: plumbLive }),
    [calibration, plumbLive],
  )
  const input = useMemo<ViewInput>(
    () => ({ view: view.view, ...size, landmarks: shown, calibration: shownCalibration }),
    [view.view, size, shown, shownCalibration],
  )
  const results = useMemo(
    () =>
      evaluateResults(
        viewMeasurements(view.view).map(({ def, side }) => computeMeasurement(def, side, input)),
        { sex, overrides },
      ),
    [view.view, input, sex, overrides],
  )
  const highlighted = results.find((r) => r.key === highlightKey)
  const highlightIds = useMemo(
    () =>
      new Set(
        highlighted
          ? Object.values(
              measurementById(highlighted.measurementId).source(highlighted.side).landmarks,
            )
          : [],
      ),
    [highlighted],
  )
  const steps = useMemo(
    () => guidedSteps(view.view, landmarks).map((d) => d.id),
    [view.view, landmarks],
  )

  const guides = useMemo<CanvasGuides>(() => {
    const roll = shownCalibration.rollCorrectionDeg
    const grid = overlays.grid
      ? levelGrid(size, roll, gridSpacingPx(size, shownCalibration.pxPerCm))
      : null
    const through = shown.find((l) => l.id === selectedId) ?? {
      x: size.width / 2,
      y: size.height / 2,
    }
    const cross = overlays.references ? levelCross(size, roll, through) : null
    const figures: Figure[] = overlays.measurements
      ? results.flatMap((result) => {
          const shapes = measurementShapes(result, input)
          return shapes ? [{ shapes, status: result.status }] : []
        })
      : []
    const scale = viewport?.scale ?? 1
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
      shown
        .filter((l) => overlays.labels || l.id === selectedId)
        .map((l) => ({ id: l.id, text: l.id, x: l.x, y: l.y, pinned: l.id === selectedId })),
      scale,
    )
    return {
      labels,
      grid: grid ? [...grid.vertical, ...grid.horizontal] : [],
      references: cross ? [cross.horizontal, cross.vertical] : [],
      plumb: overlays.plumb ? plumbLine(view.view, shown, size, shownCalibration) : null,
      figures,
      highlightKey,
      toolPoints: tool.kind === 'scale' || tool.kind === 'vertical' ? tool.points : [],
    }
  }, [
    overlays,
    size,
    shown,
    shownCalibration,
    selectedId,
    results,
    input,
    view.view,
    highlightKey,
    tool,
    viewport?.scale,
  ])

  const onContainer = useCallback(
    (next: ImageSize) => {
      setBox(next)
      setViewport((current) => (current && !fitted.current ? current : fitViewport(next, size)))
    },
    [size],
  )

  const moveViewport = (next: Viewport) => {
    fitted.current = false
    setViewport(next)
  }

  const zoom = (factor: number) => {
    if (!box || !viewport) return
    moveViewport(
      zoomAt(viewport, factor, { x: box.width / 2, y: box.height / 2 }, scaleLimits(box, size)),
    )
  }

  const fit = () => {
    if (!box) return
    fitted.current = true
    setViewport(fitViewport(box, size))
  }

  /** Switches tool; guided placement zooms to each landmark in turn. */
  const changeTool = (next: Tool) => {
    setTool(next)
    if (next.kind !== 'guided') {
      if (tool.kind === 'guided') fit()
      return
    }
    const id = next.steps[next.index]
    if (!id || !box) return
    const placed = store.getState().landmarks.find((l) => l.id === id)
    const target =
      placed ??
      templatePosition(
        view.view,
        id,
        size,
        calibration.anteriorSign ?? definition.defaultAnteriorSign ?? 1,
      )
    if (!target) return
    const fitScale = fitViewport(box, size).scale
    moveViewport(
      centreOn(box, target, Math.min(scaleLimits(box, size).max, fitScale * GUIDED_ZOOM)),
    )
  }

  const onTap = (point: Point) => {
    const state = store.getState()
    switch (tool.kind) {
      case 'select':
        state.select(null)
        return
      case 'scale':
      case 'vertical': {
        const done = tool.points.length >= TOOL_POINTS[tool.kind]
        setTool({ ...tool, points: done ? [point] : [...tool.points, point] })
        return
      }
      case 'place':
        state.place(tool.id, point)
        setTool(SELECT)
        return
      case 'guided': {
        const id = tool.steps[tool.index]
        if (id) state.place(id, point)
        if (tool.index + 1 < tool.steps.length) {
          changeTool({ ...tool, index: tool.index + 1 })
        } else {
          toast.success('Guided placement done.')
          changeTool(SELECT)
        }
      }
    }
  }

  const onPlumb = (point: Point, done: boolean) => {
    const offset = plumbOffsetThrough(view.view, shown, size, calibration.rollCorrectionDeg, point)
    if (offset === null) return
    if (done) {
      setPlumbLive(null)
      store.getState().setCalibration({ plumbOffsetPx: offset })
    } else {
      setPlumbLive(offset)
    }
  }

  const rerun = async () => {
    setConfirmRerun(false)
    setRerunning(true)
    try {
      const fresh = await detectLandmarks(view.view, image, size)
      store.getState().replaceLandmarks(mergeRerun(store.getState().landmarks, fresh))
      toast.success('Unconfirmed landmarks updated.')
    } catch (error) {
      toast.error(userMessage(error))
    } finally {
      setRerunning(false)
    }
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target as HTMLElement
    if (target.closest('input, textarea, select, [role="menu"], [role="dialog"]')) return
    const state = store.getState()
    const command = event.metaKey || event.ctrlKey
    const key = event.key.toLowerCase()
    if (command && !readOnly && (key === 'z' || key === 'y')) {
      event.preventDefault()
      if (key === 'y' || event.shiftKey) state.redo()
      else state.undo()
      return
    }
    // The rest only applies when the canvas has focus.
    if (!target.dataset.editorCanvas) return
    const selected = state.selectedId
    if (event.key === 'Tab') {
      if (state.selectNext(event.shiftKey ? -1 : 1)) event.preventDefault()
    } else if (event.key in NUDGE && selected && !readOnly) {
      event.preventDefault()
      const step = event.shiftKey ? 10 : 1
      const d = NUDGE[event.key]
      if (d) state.nudge(selected, d.x * step, d.y * step)
    } else if (event.key === 'Enter' && selected && !readOnly) {
      event.preventDefault()
      state.confirm(selected)
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && selected && !readOnly) {
      event.preventDefault()
      if (getLandmarkDefinition(view.view, selected)?.required) {
        toast.info('Required landmarks can’t be removed; move them instead.')
      } else {
        state.remove(selected)
      }
    } else if (event.key === 'Escape') {
      if (tool.kind !== 'select') changeTool(SELECT)
      else state.select(null)
    } else if (event.key === ' ') {
      event.preventDefault()
      setPanMode(true)
    } else if (event.key === '+' || event.key === '=') {
      zoom(1.4)
    } else if (event.key === '-') {
      zoom(1 / 1.4)
    } else if (event.key === '0') {
      fit()
    }
  })

  // Keyboard shortcuts for the whole editor (undo/redo from the toolbar too), on its root.
  const root = useRef<HTMLDivElement>(null)
  const [area, areaHeight] = useFillHeight()
  useEffect(() => {
    const element = root.current
    if (!element) return
    const down = (event: KeyboardEvent) => onKeyDown(event)
    const up = (event: KeyboardEvent) => {
      if (event.key === ' ') setPanMode(false)
    }
    element.addEventListener('keydown', down)
    element.addEventListener('keyup', up)
    return () => {
      element.removeEventListener('keydown', down)
      element.removeEventListener('keyup', up)
    }
  })

  const selected = shown.find((l) => l.id === selectedId)
  const selectedDef = selectedId ? getLandmarkDefinition(view.view, selectedId) : undefined

  if (bitmap === undefined) {
    return (
      <div className="grid h-96 place-items-center">
        <Spinner />
      </div>
    )
  }
  if (bitmap === null) return <p className="text-sm">The photo couldn’t be opened.</p>

  const contextBar = (
    <ContextBar
      store={store}
      view={definition}
      size={size}
      tool={tool}
      onTool={changeTool}
      heightCm={heightCm}
      readOnly={readOnly}
    />
  )

  return (
    <div
      ref={root}
      // Phones: the editor is one screen tall under the sticky app header (3 rem), so scrolling
      // to it shows the toolbar, photo, selection actions and panel together.
      style={phone ? { height: 'calc(100dvh - 4rem)' } : undefined}
      className={cn(phone ? 'flex min-h-[32rem] scroll-mt-14 flex-col gap-2' : 'grid gap-3')}
    >
      <EditorToolbar
        store={store}
        view={definition}
        readOnly={readOnly}
        overlays={overlays}
        onOverlays={setOverlays}
        onZoom={zoom}
        onFit={fit}
        onTool={changeTool}
        guidedSteps={steps}
        heightCm={heightCm}
        onRerun={() => setConfirmRerun(true)}
        rerunning={rerunning}
        saveState={saveState}
      />
      {!phone && contextBar}
      {/* Canvas and panel fill the screen below the toolbar: side by side on desktop, the
          panel as a sheet under the canvas on tablets and phones. Phones put the context bar
          (the selected point's Confirm) right under the photo, within thumb reach. */}
      <div
        ref={phone ? undefined : area}
        style={phone ? undefined : { height: areaHeight ?? undefined }}
        className={cn(
          'gap-3',
          phone ? 'flex min-h-0 flex-1 flex-col gap-2' : 'min-h-[26rem]',
          !phone &&
            (sidePanel
              ? 'grid grid-cols-[minmax(0,1fr)_22rem] grid-rows-[minmax(0,1fr)]'
              : 'flex flex-col'),
        )}
      >
        <div
          tabIndex={0}
          data-editor-canvas="true"
          role="application"
          aria-label={`${definition.label} photo with landmarks`}
          aria-roledescription="landmark editor"
          className={cn(
            // touch-none: pans and pinches on the photo go to the editor, not the page.
            'relative touch-none overflow-hidden rounded-lg border bg-neutral-900 outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/60',
            phone ? 'min-h-48' : 'min-h-72',
            !sidePanel && 'flex-1',
            panMode && 'cursor-grab',
          )}
        >
          <EditorCanvas
            className="absolute inset-0"
            store={store}
            bitmap={bitmap}
            size={size}
            viewport={viewport}
            onViewport={moveViewport}
            onContainer={onContainer}
            guides={guides}
            highlightIds={highlightIds}
            editable={!readOnly}
            toolActive={tool.kind !== 'select'}
            panMode={panMode}
            onTap={onTap}
            plumbDraggable={!readOnly && overlays.plumb && tool.kind === 'select'}
            onPlumb={onPlumb}
          >
            <Loupe store={store} bitmap={bitmap} viewport={viewport} container={box} />
          </EditorCanvas>
        </div>
        {/* A fixed height, so the photo doesn't resize (and move) as the text changes between taps. */}
        {phone && (
          <div className="h-24 shrink-0 overflow-y-auto rounded-lg [&>div]:min-h-full">
            {contextBar}
          </div>
        )}
        <EditorPanel
          variant={sidePanel ? 'side' : 'sheet'}
          className={
            sidePanel ? 'min-h-0' : cn('min-h-0 shrink-0', phone ? 'max-h-[30%]' : 'max-h-[34%]')
          }
          store={store}
          view={definition}
          results={results}
          highlightKey={highlightKey}
          onHighlight={setHighlightKey}
          readOnly={readOnly}
          onPlace={(id) => changeTool({ kind: 'place', id })}
        />
      </div>
      <p className="sr-only" aria-live="polite">
        {selected && selectedDef ? `${selectedDef.label}: ${landmarkStatus(selected)}` : ''}
      </p>
      <AlertDialog open={confirmRerun} onOpenChange={setConfirmRerun}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Re-run AI on this photo?</AlertDialogTitle>
            <AlertDialogDescription>
              Landmarks you haven’t confirmed move to the new AI positions. Confirmed ones stay
              where they are. You can undo this.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button onClick={() => void rerun()}>Re-run AI</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
