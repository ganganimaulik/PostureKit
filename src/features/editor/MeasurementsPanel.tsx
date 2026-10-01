import { StatusBadge } from '@/components/StatusBadge'
import {
  formatRange,
  formatValue,
  getLandmarkDefinition,
  measurementById,
  type EvaluatedResult,
  type ViewDefinition,
} from '@/core'
import { cn } from '@/lib/utils'

const SIDE_WORD = { R: 'right', L: 'left' } as const

function name(result: EvaluatedResult, view: ViewDefinition): string {
  const { label } = measurementById(result.measurementId)
  // A side view holds one side only, so the side goes without saying.
  return result.side && view.kind !== 'side' ? `${label} (${SIDE_WORD[result.side]})` : label
}

function valueText(result: EvaluatedResult, view: ViewDefinition): string {
  const def = measurementById(result.measurementId)
  if (result.value !== null) {
    const secondary = result.secondary
      ? ` (${Math.abs(result.secondary.value).toFixed(1)} ${result.secondary.unit})`
      : ''
    return `${formatValue(def, result.value)}${secondary}`
  }
  switch (result.reason) {
    case 'needs-calibration':
      return 'Calibrate to measure'
    case 'missing-landmarks':
      return `Place ${result.missing.map((id) => getLandmarkDefinition(view.id, id)?.label ?? id).join(' and ')} to measure`
    default:
      return "Can't measure: the points overlap"
  }
}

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
                <span className="font-medium">{name(result, view)}</span>
                <StatusBadge status={result.status} className="shrink-0" />
              </span>
              <span className={cn(result.value === null && 'text-muted-foreground')}>
                {valueText(result, view)}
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
