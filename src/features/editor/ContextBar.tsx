import { Check, Trash2, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useStore } from 'zustand'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  getLandmarkDefinition,
  levelFrame,
  pxPerCmFromHeight,
  pxPerCmFromTwoPoints,
  rollFromVerticalReference,
  type ImageSize,
  type ViewDefinition,
} from '@/core'
import { landmarkStatus } from './landmark-status'
import type { EditorStore } from './store'
import { SELECT, type Tool } from './tools'

interface ContextBarProps {
  store: EditorStore
  view: ViewDefinition
  size: ImageSize
  tool: Tool
  onTool: (tool: Tool) => void
  heightCm: number | null
  readOnly: boolean
}

function Bar({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-12 flex-wrap items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
      {children}
    </div>
  )
}

function Cancel({ onTool, label = 'Cancel' }: { onTool: (tool: Tool) => void; label?: string }) {
  return (
    <Button variant="ghost" size="sm" onClick={() => onTool(SELECT)}>
      <X aria-hidden />
      {label}
    </Button>
  )
}

/** Scale from two points a known distance apart: asks for the distance once both are placed. */
function ScaleByDistance({
  store,
  tool,
  onTool,
}: {
  store: EditorStore
  tool: Extract<Tool, { kind: 'scale' }>
  onTool: (tool: Tool) => void
}) {
  const id = useId()
  const [cm, setCm] = useState('')
  const input = useRef<HTMLInputElement>(null)
  // Once both points are down, the distance is what's needed next.
  useEffect(() => input.current?.focus(), [])
  const [a, b] = tool.points
  if (!a || !b) {
    return (
      <Bar>
        <span className="flex-1">
          Scale: tap two points a known distance apart in the patient’s plane, such as grid lines, a
          50 cm stick or a ruler ({tool.points.length} of 2).
        </span>
        <Cancel onTool={onTool} />
      </Bar>
    )
  }
  const pxPerCm = pxPerCmFromTwoPoints(a, b, Number(cm))
  return (
    <Bar>
      <form
        className="flex flex-1 flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (!Number.isFinite(pxPerCm)) return
          store.getState().setCalibration({ pxPerCm })
          onTool(SELECT)
        }}
      >
        <label htmlFor={id}>Distance between the points</label>
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          min="0.1"
          step="0.1"
          value={cm}
          onChange={(event) => setCm(event.target.value)}
          className="h-8 w-24"
          ref={input}
          required
        />
        <span>cm</span>
        <Button type="submit" size="sm" disabled={!Number.isFinite(pxPerCm)}>
          Set scale
        </Button>
      </form>
      <Cancel onTool={onTool} />
    </Bar>
  )
}

/** The context for what's happening on the canvas: a tool's steps, guidance or the selection. */
export function ContextBar({
  store,
  view,
  size,
  tool,
  onTool,
  heightCm,
  readOnly,
}: ContextBarProps) {
  const selectedId = useStore(store, (s) => s.selectedId)
  const selected = useStore(store, (s) => s.landmarks.find((l) => l.id === s.selectedId))
  const roll = useStore(store, (s) => s.calibration.rollCorrectionDeg)

  switch (tool.kind) {
    case 'scale': {
      if (tool.method === 'points') {
        return (
          <ScaleByDistance key={tool.points.length} store={store} tool={tool} onTool={onTool} />
        )
      }
      const [top, floor] = tool.points
      const pxPerCm =
        top && floor && heightCm
          ? pxPerCmFromHeight(top, floor, heightCm, levelFrame(size, roll))
          : Number.NaN
      return (
        <Bar>
          <span className="flex-1">
            {top && floor
              ? `Patient height ${heightCm} cm gives a scale of ${pxPerCm.toFixed(1)} px per cm.`
              : `Use patient height: tap the top of the head, then the floor between the heels (${tool.points.length} of 2).`}
          </span>
          {top && floor && (
            <Button
              size="sm"
              disabled={!Number.isFinite(pxPerCm)}
              onClick={() => {
                store.getState().setCalibration({ pxPerCm })
                onTool(SELECT)
              }}
            >
              Set scale
            </Button>
          )}
          <Cancel onTool={onTool} />
        </Bar>
      )
    }
    case 'vertical': {
      const [a, b] = tool.points
      const next = a && b ? rollFromVerticalReference(a, b) : Number.NaN
      return (
        <Bar>
          <span className="flex-1">
            {a && b
              ? `This corrects the camera roll by ${next.toFixed(1)}°.`
              : `Vertical reference: tap two points along something truly vertical, such as a grid line, door frame or plumb string (${tool.points.length} of 2).`}
          </span>
          {a && b && (
            <Button
              size="sm"
              disabled={!Number.isFinite(next)}
              onClick={() => {
                store.getState().setCalibration({ rollCorrectionDeg: next })
                onTool(SELECT)
              }}
            >
              Apply
            </Button>
          )}
          <Cancel onTool={onTool} />
        </Bar>
      )
    }
    case 'place': {
      const def = getLandmarkDefinition(view.id, tool.id)
      return (
        <Bar>
          <span className="flex-1">
            Tap the photo to place <strong>{def?.label ?? tool.id}</strong>. {def?.hint}
          </span>
          <Cancel onTool={onTool} />
        </Bar>
      )
    }
    case 'guided': {
      const id = tool.steps[tool.index]
      const def = id ? getLandmarkDefinition(view.id, id) : undefined
      return (
        <Bar>
          <span className="flex-1" aria-live="polite">
            <span className="font-medium">
              Step {tool.index + 1} of {tool.steps.length}: {def?.label}.
            </span>{' '}
            {def?.hint} Tap the photo to place it.
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              onTool(
                tool.index + 1 < tool.steps.length ? { ...tool, index: tool.index + 1 } : SELECT,
              )
            }
          >
            Skip
          </Button>
          <Cancel onTool={onTool} label="Stop" />
        </Bar>
      )
    }
    case 'select': {
      if (!selected || !selectedId) {
        return (
          <Bar>
            <span className="text-muted-foreground">
              {readOnly ? (
                'This assessment is finalized. You can zoom and check the landmarks here.'
              ) : (
                <>
                  Drag a point to move it, or tap it to select and confirm it.
                  <span className="max-md:hidden">
                    {' '}
                    Keyboard: Tab picks a point, the arrow keys nudge it (Shift: 10 px), Enter
                    confirms it.
                  </span>
                </>
              )}
            </span>
          </Bar>
        )
      }
      const def = getLandmarkDefinition(view.id, selectedId)
      return (
        <Bar>
          <span className="min-w-0 flex-1">
            <span className="font-medium">{def?.label ?? selectedId}</span>
            <span className="text-muted-foreground"> · {landmarkStatus(selected)}</span>
            {def?.hint && <span className="block text-xs text-muted-foreground">{def.hint}</span>}
          </span>
          {!readOnly && !selected.confirmed && (
            <Button
              size="sm"
              className="max-md:h-11 max-md:px-4"
              onClick={() => store.getState().confirm(selectedId)}
            >
              <Check aria-hidden />
              Confirm
            </Button>
          )}
          {!readOnly && def && !def.required && (
            <Button
              variant="outline"
              size="sm"
              className="max-md:h-11"
              onClick={() => store.getState().remove(selectedId)}
            >
              <Trash2 aria-hidden />
              Remove
            </Button>
          )}
        </Bar>
      )
    }
  }
}
