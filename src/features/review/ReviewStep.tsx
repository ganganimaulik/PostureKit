import { CircleAlert, CircleCheck, Lock, RotateCcw } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { PageLoading } from '@/components/PageLoading'
import { StatusBadge } from '@/components/StatusBadge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { ALGORITHM_VERSION } from '@/config'
import {
  bilateralPairs,
  choices,
  finalizeBlockers,
  formatRange,
  generateObservations,
  getView,
  measurementById,
  withUnit,
  type FinalizeBlocker,
} from '@/core'
import { assessmentsRepo, useReferenceRanges, userMessage, type Assessment } from '@/data'
import { useAssessmentContext } from '@/features/assessments/context'
import { useIsMobile } from '@/hooks/use-mobile'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { measurementLabel, resultName, resultValue, resultView } from './result-text'
import {
  byRegion,
  evaluate,
  viewInputs,
  liveRows,
  snapshotRows,
  toSnapshot,
  type ResultRow,
} from './results'
import { useDebouncedSave } from './use-debounced-save'

function blockerText(blocker: FinalizeBlocker, protocol: Assessment['protocol']): string {
  if (blocker.reason === 'no-photos') return 'Add at least one photo to finalize.'
  const view = getView(blocker.view, protocol).label
  const count = blocker.landmarks.length
  return `${view}: ${count} landmark${count === 1 ? '' : 's'} to place.`
}

function ResultsTable({ title, rows }: { title: string; rows: readonly ResultRow[] }) {
  // Phones: two columns (the reference under the name, the status under the value), so
  // nothing scrolls sideways.
  const { assessment } = useAssessmentContext()
  const phone = useIsMobile()
  return (
    <div className="overflow-x-auto rounded-lg border">
      {/* Fixed columns, so the region tables line up with each other. */}
      <table className="w-full table-fixed text-sm md:min-w-[36rem]">
        <caption className="border-b bg-muted/40 px-3 py-2 text-left font-medium">{title}</caption>
        {phone ? (
          <colgroup>
            <col className="w-[58%]" />
            <col className="w-[42%]" />
          </colgroup>
        ) : (
          <colgroup>
            <col className="w-[31%]" />
            <col className="w-[25%]" />
            <col className="w-[21%]" />
            <col className="w-[23%]" />
          </colgroup>
        )}
        <thead className="text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-normal">Measurement</th>
            <th className="px-3 py-2 font-normal">Value</th>
            {!phone && <th className="px-3 py-2 font-normal">Reference</th>}
            {!phone && <th className="px-3 py-2 font-normal">Status</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const formatted = formatRange(measurementById(row.measurementId), row.range)
            const reference = `${formatted ?? '—'}${row.placeholder && formatted ? ' (placeholder)' : ''}`
            return (
              <tr key={row.key} className="border-t align-top">
                <td className="px-3 py-2">
                  <span className="block font-medium">{resultName(row)}</span>
                  <span className="block text-xs text-muted-foreground">
                    {resultView(row, assessment.protocol)}
                  </span>
                  {phone && (
                    <span className="mt-1 block text-xs text-muted-foreground">
                      Reference {reference}
                    </span>
                  )}
                </td>
                <td className={cn('px-3 py-2', row.value === null && 'text-muted-foreground')}>
                  {resultValue(row)}
                  {phone && (
                    <span className="mt-1 block">
                      <StatusBadge status={row.status} />
                    </span>
                  )}
                </td>
                {!phone && <td className="px-3 py-2 text-muted-foreground">{reference}</td>}
                {!phone && (
                  <td className="px-3 py-2">
                    <StatusBadge status={row.status} />
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function RightLeftTable({ rows }: { rows: readonly ResultRow[] }) {
  const { assessment } = useAssessmentContext()
  const pairs = bilateralPairs(rows).filter((p) => p.right.value !== null || p.left.value !== null)
  if (pairs.length === 0) return null
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full table-fixed text-sm md:min-w-[36rem]">
        <caption className="border-b bg-muted/40 px-3 py-2 text-left font-medium">
          Right vs left
        </caption>
        <colgroup>
          <col className="w-[34%]" />
          <col className="w-[24%]" />
          <col className="w-[24%]" />
          <col className="w-[18%]" />
        </colgroup>
        <thead className="text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-normal">Measurement</th>
            <th className="px-3 py-2 font-normal">Right</th>
            <th className="px-3 py-2 font-normal">Left</th>
            <th className="px-3 py-2 font-normal">Difference (R − L)</th>
          </tr>
        </thead>
        <tbody>
          {pairs.map((pair) => {
            const def = measurementById(pair.measurementId)
            return (
              <tr key={pair.measurementId} className="border-t">
                <td className="px-3 py-2 font-medium">
                  {measurementLabel(def, assessment.protocol)}
                </td>
                <td className="px-3 py-2">{resultValue(pair.right)}</td>
                <td className="px-3 py-2">{resultValue(pair.left)}</td>
                <td className="px-3 py-2">
                  {pair.difference === null
                    ? '—'
                    : withUnit(
                        `${pair.difference > 0 ? '+' : pair.difference < 0 ? '−' : ''}${Math.abs(pair.difference).toFixed(1)}`,
                        def.unit,
                      )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** What the clinician has written here; `stored` follows the saved assessment. */
type Edit = { kind: 'stored' } | { kind: 'generated' } | { kind: 'edited'; text: string }

function FinalizedSummary({ assessment }: { assessment: Assessment }) {
  return (
    <Alert>
      <Lock aria-hidden />
      <AlertTitle>Finalized</AlertTitle>
      <AlertDescription>
        {assessment.finalizedAt && `Finalized ${formatDateTime(assessment.finalizedAt)}. `}
        The results below are stored as they were then
        {assessment.algorithmVersion && ` (algorithm ${assessment.algorithmVersion})`}. Reopen the
        assessment to change it.
      </AlertDescription>
    </Alert>
  )
}

/** /assessments/:id/review (docs/SPEC.md §5.5 step 4). */
export function ReviewStep() {
  const { assessment, patient, views } = useAssessmentContext()
  const overrides = useReferenceRanges()
  const finalized = assessment.status === 'finalized'
  const observationsId = useId()
  const notesId = useId()
  const [observations, setObservations] = useState<Edit>({ kind: 'stored' })
  const [notes, setNotes] = useState<string | null>(null)

  const [finalizing, setFinalizing] = useState(false)
  const saver = useDebouncedSave<{ observations?: string | null; notes?: string }>(
    async (patch) => {
      await assessmentsRepo.saveReview(assessment.id, patch)
    },
    (error) => toast.error(userMessage(error)),
  )

  const evaluated = useMemo(
    () =>
      overrides === undefined
        ? []
        : evaluate(assessment.protocol, views, {
            sex: patient?.sex ?? 'unspecified',
            overrides,
          }).filter((row) => !assessment.focus || assessment.focus.keys.includes(row.key)),
    [assessment.focus, assessment.protocol, views, patient?.sex, overrides],
  )
  const rows = useMemo(
    () =>
      finalized && assessment.results
        ? snapshotRows(assessment.protocol, assessment.results)
        : liveRows(evaluated),
    [finalized, assessment.results, assessment.protocol, evaluated],
  )
  const generated = useMemo(
    () => generateObservations(evaluated, assessment.protocol).join('\n'),
    [evaluated, assessment.protocol],
  )
  const inputs = viewInputs(views)
  const blockers = finalizeBlockers(assessment.protocol, inputs, assessment.focus)
  const { focus } = assessment
  const missingPhotos =
    focus && !finalized && !blockers.length
      ? choices.flatMap(({ view, items }) => {
          if (inputs.some((input) => input.view === view.id && !input.excluded)) return []
          const labels = items
            .filter((item) => focus.keys.includes(item.key))
            .map((item) => item.label)
          return labels.length ? [{ view, labels }] : []
        })
      : []

  if (overrides === undefined) return <PageLoading />

  const observationsText =
    observations.kind === 'edited'
      ? observations.text
      : observations.kind === 'generated'
        ? generated
        : (assessment.observations ?? generated)
  const edited =
    observations.kind === 'edited' ||
    (observations.kind === 'stored' && assessment.observations !== undefined)
  const notesText = notes ?? assessment.notes ?? ''

  const finalize = async () => {
    setFinalizing(true)
    saver.cancel()
    try {
      await assessmentsRepo.finalize(assessment.id, {
        results: toSnapshot(evaluated),
        algorithmVersion: ALGORITHM_VERSION,
        observations: observationsText.trim(),
        // Finalizing cancels pending autosaves, including a pending deletion.
        notes: notesText.trim(),
      })
      setObservations({ kind: 'stored' })
      setNotes(null)
      toast.success('Assessment finalized.')
    } catch (error) {
      toast.error(userMessage(error))
    } finally {
      setFinalizing(false)
    }
  }

  return (
    <div className="grid gap-6">
      {finalized ? (
        <FinalizedSummary assessment={assessment} />
      ) : blockers.length > 0 ? (
        <Alert>
          <CircleAlert aria-hidden />
          <AlertTitle>Not ready to finalize</AlertTitle>
          <AlertDescription>
            <ul className="mt-2 grid gap-1">
              {blockers.map((blocker) => (
                <li key={blocker.reason === 'no-photos' ? blocker.reason : blocker.view}>
                  <Link
                    className="underline underline-offset-2"
                    to={
                      blocker.reason === 'no-photos'
                        ? `/assessments/${assessment.id}/capture`
                        : `/assessments/${assessment.id}/analyse?view=${blocker.view}`
                    }
                  >
                    {blockerText(blocker, assessment.protocol)}
                  </Link>
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : missingPhotos.length ? (
        <Alert>
          <CircleAlert aria-hidden />
          <AlertTitle>Selected photos missing</AlertTitle>
          <AlertDescription>
            You can finalize now, but these measurements will be unavailable.
            <ul className="my-2 grid gap-1">
              {missingPhotos.map(({ view, labels }) => (
                <li key={view.id}>
                  <strong>{view.label}</strong> — {labels.join(', ')}
                </li>
              ))}
            </ul>
            <Link to={`/assessments/${assessment.id}/capture`}>Add missing photos</Link>
          </AlertDescription>
        </Alert>
      ) : (
        <Alert>
          <CircleCheck aria-hidden />
          <AlertTitle>Ready to finalize</AlertTitle>
          <AlertDescription>
            Finalizing saves the results and notes. You can reopen the assessment later.
          </AlertDescription>
        </Alert>
      )}

      <section aria-labelledby="results-heading" className="grid gap-3">
        <h2 id="results-heading" className="text-lg font-semibold">
          Results
        </h2>
        {byRegion(rows).map(({ region, rows: regionRows }) => (
          <ResultsTable key={region.id} title={region.label} rows={regionRows} />
        ))}
        <RightLeftTable rows={rows} />
      </section>

      <section aria-labelledby="text-heading" className="grid gap-4">
        <h2 id="text-heading" className="text-lg font-semibold">
          Observations and notes
        </h2>
        {finalized ? (
          <>
            <div className="grid gap-1">
              <h3 className="text-sm font-medium">Observations</h3>
              <p className="text-sm whitespace-pre-line">
                {assessment.observations || 'No observations.'}
              </p>
            </div>
            <div className="grid gap-1">
              <h3 className="text-sm font-medium">Clinician notes and recommendations</h3>
              <p className="text-sm whitespace-pre-line">{assessment.notes || 'No notes.'}</p>
            </div>
          </>
        ) : (
          <>
            <div className="grid gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor={observationsId} className="text-sm font-medium">
                  Observations
                </label>
                {edited && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setObservations({ kind: 'generated' })
                      saver.schedule({ observations: null })
                    }}
                  >
                    <RotateCcw aria-hidden />
                    Use generated observations
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {edited
                  ? 'Edited by you. Results changes no longer update this text.'
                  : 'Written from the borderline and out-of-range results, head to foot. Edit freely.'}
              </p>
              <Textarea
                id={observationsId}
                rows={Math.min(12, Math.max(4, observationsText.split('\n').length + 1))}
                value={observationsText}
                onChange={(event) => {
                  setObservations({ kind: 'edited', text: event.target.value })
                  saver.schedule({ observations: event.target.value })
                }}
              />
            </div>
            <div className="grid gap-2">
              <label htmlFor={notesId} className="text-sm font-medium">
                Clinician notes and recommendations
              </label>
              <Textarea
                id={notesId}
                rows={5}
                value={notesText}
                onChange={(event) => {
                  setNotes(event.target.value)
                  saver.schedule({ notes: event.target.value })
                }}
              />
            </div>
          </>
        )}
      </section>

      {!finalized && (
        <div className="flex flex-wrap items-center justify-end gap-3 border-t pt-4">
          {blockers.length > 0 && (
            <p className="text-sm text-muted-foreground">
              Resolve the missing items listed above to finalize.
            </p>
          )}
          <Button onClick={() => void finalize()} disabled={blockers.length > 0 || finalizing}>
            <Lock aria-hidden />
            Finalize
          </Button>
        </div>
      )}
    </div>
  )
}
