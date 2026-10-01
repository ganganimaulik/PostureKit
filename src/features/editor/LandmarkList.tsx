import { Check, MapPin, Trash2 } from 'lucide-react'
import { useStore } from 'zustand'
import { Button } from '@/components/ui/button'
import type { ViewDefinition } from '@/core'
import { cn } from '@/lib/utils'
import { landmarkStatus } from './landmark-status'
import { MarkerIcon } from './MarkerIcon'
import { markerKind } from './markers'
import type { EditorStore } from './store'

/**
 * Every landmark of the view with its status, in head-to-foot order: select, confirm, place
 * or remove without the canvas (keyboard and screen-reader friendly).
 */
export function LandmarkList({
  store,
  view,
  readOnly,
  onPlace,
}: {
  store: EditorStore
  view: ViewDefinition
  readOnly: boolean
  onPlace: (id: string) => void
}) {
  const landmarks = useStore(store, (s) => s.landmarks)
  const selectedId = useStore(store, (s) => s.selectedId)
  const byId = new Map(landmarks.map((l) => [l.id, l]))

  return (
    <ul className="grid gap-1" aria-label="Landmarks">
      {view.landmarks.map((def) => {
        const landmark = byId.get(def.id)
        const selected = def.id === selectedId
        return (
          <li
            key={def.id}
            className={cn(
              'flex items-center gap-2 rounded-lg border px-2 py-1.5 text-sm',
              selected && 'border-primary bg-muted',
            )}
          >
            <button
              type="button"
              disabled={!landmark}
              aria-pressed={selected}
              onClick={() => store.getState().select(selected ? null : def.id)}
              className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:cursor-default"
            >
              {landmark ? (
                <MarkerIcon kind={markerKind(landmark)} size={12} />
              ) : (
                <span
                  className="size-3 shrink-0 rounded-full border border-dashed border-muted-foreground"
                  aria-hidden
                />
              )}
              <span className="min-w-0">
                <span className="block truncate font-medium">
                  {def.label}
                  {!def.required && (
                    <span className="font-normal text-muted-foreground"> (optional)</span>
                  )}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {landmarkStatus(landmark)}
                </span>
              </span>
            </button>
            {!readOnly && landmark && !landmark.confirmed && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => store.getState().confirm(def.id)}
                aria-label={`Confirm ${def.label}`}
              >
                <Check aria-hidden />
                Confirm
              </Button>
            )}
            {!readOnly && !landmark && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onPlace(def.id)}
                aria-label={`Place ${def.label}`}
              >
                <MapPin aria-hidden />
                Place
              </Button>
            )}
            {!readOnly && landmark && !def.required && (
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => store.getState().remove(def.id)}
                aria-label={`Remove ${def.label}`}
              >
                <Trash2 aria-hidden />
              </Button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
