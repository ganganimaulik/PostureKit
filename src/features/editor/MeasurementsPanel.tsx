import { StatusBadge } from '@/components/StatusBadge'
import { formatRange, measurementById, type EvaluatedResult, type ViewDefinition } from '@/core'
import { resultName, resultValue } from '@/features/review/result-text'
import { cn } from '@/lib/utils'

/**
 * Live measurements for the view (docs/SPEC.md §9): name, value with direction, reference and
 * status. Picking a row highlights its landmarks and drawing; picking it again clears that.
 */
export function MeasurementsPanel({
  results,
  view,
  highlightKey,
  onHighlight,
}: {
  results: readonly EvaluatedResult[]
  view: ViewDefinition
  highlightKey: string | null
  onHighlight: (key: string | null) => void
}) {
  if (results.length === 0) {
    return <p className="p-3 text-sm text-muted-foreground">No measurements use this view.</p>
  }
  return (
    <ul className="grid gap-1" aria-label="Measurements">
      {results.map((result) => {
        const def = measurementById(result.measurementId)
        const reference = formatRange(def, result.range?.range ?? null)
        const highlighted = result.key === highlightKey
        return (
          <li key={result.key}>
            <button
              type="button"
              aria-pressed={highlighted}
              onClick={() => onHighlight(highlighted ? null : result.key)}
              className={cn(
                'grid w-full gap-1 rounded-lg border px-3 py-2 text-left text-sm transition-colors hover:bg-muted/60',
                highlighted && 'border-primary bg-muted',
              )}
            >
              <span className="flex items-start justify-between gap-2">
                {/* A side view holds one side only, so the side goes without saying. */}
                <span className="font-medium">{resultName(result, view.kind !== 'side')}</span>
                <StatusBadge status={result.status} className="shrink-0" />
              </span>
              <span className={cn(result.value === null && 'text-muted-foreground')}>
                {resultValue(result)}
              </span>
              <span className="text-xs text-muted-foreground">
                {reference ? `Reference ${reference}` : 'No reference range set'}
                {result.range && !result.range.validated && result.range.origin === 'default'
                  ? ' (placeholder)'
                  : ''}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
