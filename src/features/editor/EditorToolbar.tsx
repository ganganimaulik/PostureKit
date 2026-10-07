import {
  CheckCheck,
  CircleAlert,
  Crosshair,
  FlipHorizontal2,
  Layers,
  Loader2,
  Maximize,
  Redo2,
  RefreshCw,
  Ruler,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { useStore } from 'zustand'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Separator } from '@/components/ui/separator'
import type { ViewDefinition } from '@/core'
import type { EditorStore } from './store'
import type { OverlaySettings, Tool } from './tools'
import type { SaveState } from './use-autosave'

const OVERLAY_LABELS: Readonly<Record<keyof OverlaySettings, string>> = {
  measurements: 'Measurements',
  labels: 'Landmark labels',
  plumb: 'Plumb line',
  grid: 'Grid',
  references: 'Level references',
}

interface EditorToolbarProps {
  store: EditorStore
  view: ViewDefinition
  readOnly: boolean
  overlays: OverlaySettings
  onOverlays: (patch: Partial<OverlaySettings>) => void
  onZoom: (factor: number) => void
  onFit: () => void
  onTool: (tool: Tool) => void
  /** Required landmarks still estimated or missing. */
  guidedSteps: readonly string[]
  /** null when the patient has no height recorded. */
  heightCm: number | null
  onRerun: () => void
  rerunning: boolean
  saveState: SaveState
}

function SaveIndicator({ state }: { state: SaveState }) {
  return (
    <output className="flex items-center gap-1.5 text-xs text-muted-foreground">
      {state === 'saving' && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
      {state === 'error' && <CircleAlert className="size-3.5 text-destructive" aria-hidden />}
      {state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : "Couldn't save"}
    </output>
  )
}

/** Zoom, undo/redo, overlays, tools and bulk actions above the canvas (docs/SPEC.md §9). */
export function EditorToolbar({
  store,
  view,
  readOnly,
  overlays,
  onOverlays,
  onZoom,
  onFit,
  onTool,
  guidedSteps,
  heightCm,
  onRerun,
  rerunning,
  saveState,
}: EditorToolbarProps) {
  const canUndo = useStore(store, (s) => s.past.length > 0)
  const canRedo = useStore(store, (s) => s.future.length > 0)
  const aiToConfirm = useStore(
    store,
    (s) => s.landmarks.filter((l) => l.source === 'ai' && !l.confirmed).length,
  )
  const anteriorSign = useStore(store, (s) => s.calibration.anteriorSign)
  const hasScale = useStore(store, (s) => (s.calibration.pxPerCm ?? 0) > 0)
  const hasRoll = useStore(store, (s) => s.calibration.rollCorrectionDeg !== 0)
  const overlayKeys = (Object.keys(OVERLAY_LABELS) as (keyof OverlaySettings)[]).filter(
    (key) => key !== 'plumb' || view.plumb,
  )

  return (
    <div
      role="toolbar"
      aria-label="Editor tools"
      // Phones: one row that scrolls sideways, so the photo keeps the height. `relative` keeps
      // the labels hidden with sr-only (absolute) inside the scroll box, or they widen the page.
      className="relative flex items-center gap-1.5 max-md:-mx-1 max-md:overflow-x-auto max-md:px-1 max-md:py-0.5 max-md:[scrollbar-width:none] md:flex-wrap [&>*]:shrink-0"
    >
      <Button
        variant="outline"
        size="icon-sm"
        onClick={() => onZoom(1 / 1.4)}
        aria-label="Zoom out"
      >
        <ZoomOut aria-hidden />
      </Button>
      <Button variant="outline" size="icon-sm" onClick={() => onZoom(1.4)} aria-label="Zoom in">
        <ZoomIn aria-hidden />
      </Button>
      <Button variant="outline" size="icon-sm" onClick={onFit} aria-label="Fit photo">
        <Maximize aria-hidden />
      </Button>
      {!readOnly && (
        <>
          <Separator orientation="vertical" className="mx-1 h-6" />
          <Button
            variant="outline"
            size="icon-sm"
            disabled={!canUndo}
            onClick={() => store.getState().undo()}
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 aria-hidden />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            disabled={!canRedo}
            onClick={() => store.getState().redo()}
            aria-label="Redo"
            title="Redo (Ctrl+Shift+Z)"
          >
            <Redo2 aria-hidden />
          </Button>
        </>
      )}
      <Separator orientation="vertical" className="mx-1 h-6" />
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
          <Layers aria-hidden />
          <span className="max-md:sr-only">Overlays</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-52">
          {overlayKeys.map((key) => (
            <DropdownMenuCheckboxItem
              key={key}
              checked={overlays[key]}
              onCheckedChange={(checked) => onOverlays({ [key]: checked })}
            >
              {OVERLAY_LABELS[key]}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {!readOnly && (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
              <Ruler aria-hidden />
              <span className="max-md:sr-only">Tools</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-64">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Scale</DropdownMenuLabel>
                <DropdownMenuItem
                  onClick={() => onTool({ kind: 'scale', method: 'points', points: [] })}
                >
                  Two points a known distance apart
                </DropdownMenuItem>
                {view.heightScale && (
                  <DropdownMenuItem
                    disabled={heightCm === null}
                    onClick={() => onTool({ kind: 'scale', method: 'height', points: [] })}
                  >
                    {heightCm === null
                      ? 'Use patient height (add it to the patient first)'
                      : `Use patient height (${heightCm} cm)`}
                  </DropdownMenuItem>
                )}
                {hasScale && (
                  <DropdownMenuItem
                    onClick={() => store.getState().setCalibration({ pxPerCm: undefined })}
                  >
                    Clear the scale
                  </DropdownMenuItem>
                )}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>Camera roll</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => onTool({ kind: 'vertical', points: [] })}>
                  Vertical reference
                </DropdownMenuItem>
                {hasRoll && (
                  <DropdownMenuItem
                    onClick={() => store.getState().setCalibration({ rollCorrectionDeg: 0 })}
                  >
                    Reset the roll correction
                  </DropdownMenuItem>
                )}
              </DropdownMenuGroup>
              {view.kind === 'side' && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() =>
                      store.getState().setCalibration({
                        anteriorSign:
                          (anteriorSign ?? view.defaultAnteriorSign ?? 1) === 1 ? -1 : 1,
                      })
                    }
                  >
                    <FlipHorizontal2 aria-hidden />
                    Flip facing direction (faces image-
                    {(anteriorSign ?? view.defaultAnteriorSign ?? 1) === 1 ? 'right' : 'left'})
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          {guidedSteps.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onTool({ kind: 'guided', steps: guidedSteps, index: 0 })}
            >
              <Crosshair aria-hidden />
              Guided<span className="max-md:sr-only"> placement</span> ({guidedSteps.length})
            </Button>
          )}
          {aiToConfirm > 0 && (
            <Button variant="outline" size="sm" onClick={() => store.getState().confirmAllAi()}>
              <CheckCheck aria-hidden />
              Confirm<span className="max-md:sr-only"> all</span> AI
              <span className="max-md:sr-only"> points</span> ({aiToConfirm})
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={onRerun} disabled={rerunning}>
            <RefreshCw aria-hidden className={rerunning ? 'animate-spin' : undefined} />
            <span className="max-md:sr-only">Re-run AI</span>
          </Button>
        </>
      )}
      <div className="ml-auto">{!readOnly && <SaveIndicator state={saveState} />}</div>
    </div>
  )
}
