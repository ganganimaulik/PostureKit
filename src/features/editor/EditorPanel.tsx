import { ChevronDown, ChevronUp } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { EvaluatedResult, ViewDefinition } from '@/core'
import { cn } from '@/lib/utils'
import { LandmarkList } from './LandmarkList'
import { MeasurementsPanel } from './MeasurementsPanel'
import type { EditorStore } from './store'

interface EditorPanelProps {
  /** `side` next to the canvas on desktop; `sheet` below it on tablets and phones. */
  variant: 'side' | 'sheet'
  store: EditorStore
  view: ViewDefinition
  results: readonly EvaluatedResult[]
  highlightKey: string | null
  onHighlight: (key: string | null) => void
  readOnly: boolean
  onPlace: (id: string) => void
  className?: string
}

/** Live measurements and the landmark list (docs/SPEC.md §9). */
export function EditorPanel({
  variant,
  store,
  view,
  results,
  highlightKey,
  onHighlight,
  readOnly,
  onPlace,
  className,
}: EditorPanelProps) {
  const [tab, setTab] = useState<string>('measurements')
  const [open, setOpen] = useState(true)
  const sheet = variant === 'sheet'

  return (
    <section
      aria-label="Measurements and landmarks"
      className={cn('flex min-h-0 flex-col rounded-lg border', className)}
    >
      <Tabs
        value={tab}
        onValueChange={(next) => setTab(String(next))}
        className="min-h-0 flex-1 gap-0"
      >
        <div className="flex items-center gap-2 border-b p-2">
          <TabsList className="flex-1">
            <TabsTrigger value="measurements">Measurements</TabsTrigger>
            <TabsTrigger value="landmarks">Landmarks</TabsTrigger>
          </TabsList>
          {sheet && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-expanded={open}
              aria-label={open ? 'Hide the panel' : 'Show the panel'}
              onClick={() => setOpen(!open)}
            >
              {open ? <ChevronDown aria-hidden /> : <ChevronUp aria-hidden />}
            </Button>
          )}
        </div>
        {open && (
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            <TabsContent value="measurements">
              <MeasurementsPanel
                results={results}
                view={view}
                highlightKey={highlightKey}
                onHighlight={onHighlight}
              />
            </TabsContent>
            <TabsContent value="landmarks">
              <LandmarkList store={store} view={view} readOnly={readOnly} onPlace={onPlace} />
            </TabsContent>
          </div>
        )}
      </Tabs>
    </section>
  )
}
