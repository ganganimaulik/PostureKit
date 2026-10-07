import { FileText } from 'lucide-react'
import { useEffect, useEffectEvent, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { PageHeader } from '@/components/PageHeader'
import { PageLoading } from '@/components/PageLoading'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@/components/ui/empty'
import { Spinner } from '@/components/ui/spinner'
import { viewsFor, type ViewId } from '@/core'
import {
  reportsRepo,
  useAssessment,
  useAssessmentViews,
  useLatestReport,
  usePatient,
  userMessage,
  useSettings,
  type Assessment,
  type AssessmentView,
  type Patient,
} from '@/data'
import { PROTOCOL_LABELS } from '@/features/assessments/steps'
import { useIsMobile } from '@/hooks/use-mobile'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { annotatedImages, logoDataUrl, reportFileName } from '@/features/reports/build'
import { CHANGE_LABEL, compareRows, orderPair } from './compare-model'
import { ReportActions } from '@/features/reports/ReportActions'
import { clinicFor, patientFor } from '@/features/reports/report-model'

type Images = Partial<Record<ViewId, string>>

const RESULT_TONE = {
  improved: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  worse: 'border-red-300 bg-red-50 text-red-900',
  unchanged: 'text-muted-foreground',
} as const

function Problem({ text, patientId }: { text: string; patientId?: string }) {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyTitle>Can't compare these</EmptyTitle>
        <EmptyDescription>{text}</EmptyDescription>
      </EmptyHeader>
      {patientId && (
        <EmptyContent>
          <Link to={`/patients/${patientId}`} className={buttonVariants({ variant: 'outline' })}>
            Back to the patient
          </Link>
        </EmptyContent>
      )}
    </Empty>
  )
}

/** /patients/:patientId/compare?a=…&b=… (docs/SPEC.md §5.6). */
export function ComparePage() {
  const { patientId } = useParams()
  const [params] = useSearchParams()
  const patient = usePatient(patientId)
  const first = useAssessment(params.get('a') ?? undefined)
  const second = useAssessment(params.get('b') ?? undefined)
  const firstViews = useAssessmentViews(first?.id)
  const secondViews = useAssessmentViews(second?.id)

  if (
    patient === undefined ||
    first === undefined ||
    second === undefined ||
    firstViews === undefined ||
    secondViews === undefined
  ) {
    return <PageLoading />
  }
  const title = 'Compare assessments'
  if (!patient || !first || !second) {
    return (
      <>
        <PageHeader title={title} />
        <Problem text="One of the assessments no longer exists." patientId={patient?.id} />
      </>
    )
  }
  const problem =
    first.id === second.id
      ? 'Pick two different assessments.'
      : first.patientId !== patient.id || second.patientId !== patient.id
        ? 'Both assessments must belong to this patient.'
        : first.status !== 'finalized' || second.status !== 'finalized'
          ? 'Both assessments must be finalized.'
          : first.protocol !== second.protocol
            ? 'Only assessments of the same protocol can be compared.'
            : null
  if (problem) {
    return (
      <>
        <PageHeader title={title} />
        <Problem text={problem} patientId={patient.id} />
      </>
    )
  }

  const [before, after] = orderPair(first, second)
  const firstIsBefore = before.id === first.id
  return (
    <Comparison
      patient={patient}
      before={before}
      after={after}
      beforeViews={firstIsBefore ? firstViews : secondViews}
      afterViews={firstIsBefore ? secondViews : firstViews}
    />
  )
}

function Comparison({
  patient,
  before,
  after,
  beforeViews,
  afterViews,
}: {
  patient: Patient
  before: Assessment
  after: Assessment
  beforeViews: AssessmentView[]
  afterViews: AssessmentView[]
}) {
  const settings = useSettings()
  const report = useLatestReport(after.id, before.id)
  const [images, setImages] = useState<{ before: Images; after: Images } | null>(null)
  const [busy, setBusy] = useState(false)
  const rows = compareRows(before, after)
  // Phones: before and after share a column, the result sits under the change.
  const phone = useIsMobile()

  // Draw both assessments' photos once (again only if either changes); the PDF reuses them.
  const draw = useEffectEvent(() =>
    Promise.all([annotatedImages(before, beforeViews), annotatedImages(after, afterViews)]),
  )
  const version = `${before.id}:${before.updatedAt} ${after.id}:${after.updatedAt}`
  useEffect(() => {
    let cancelled = false
    draw()
      .then(([a, b]) => {
        if (!cancelled) setImages({ before: a, after: b })
      })
      .catch((error: unknown) => toast.error(userMessage(error)))
    return () => {
      cancelled = true
    }
  }, [version])

  const views = viewsFor(after.protocol).filter(
    (def) => images && (images.before[def.id] || images.after[def.id]),
  )
  const fileName = reportFileName(patient.patientCode, before.assessedAt, after.assessedAt)

  const create = async () => {
    if (!images || settings === undefined) return
    setBusy(true)
    try {
      const { renderComparePdf } = await import('@/features/reports/pdf/render')
      const pdf = await renderComparePdf({
        title: `${PROTOCOL_LABELS[after.protocol]} posture comparison`,
        clinic: clinicFor(settings, await logoDataUrl(settings)),
        patient: patientFor(patient, after),
        before: { date: formatDate(before.assessedAt) },
        after: { date: formatDate(after.assessedAt) },
        views: views.map((def) => ({
          id: def.id,
          label: def.label,
          ...(images.before[def.id] ? { before: images.before[def.id] } : {}),
          ...(images.after[def.id] ? { after: images.after[def.id] } : {}),
        })),
        rows,
        algorithmVersion: after.algorithmVersion ?? '',
      })
      await reportsRepo.save({ assessmentId: after.id, compareAssessmentId: before.id, pdf })
      toast.success('Comparison report ready.')
    } catch (error) {
      toast.error(userMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Compare assessments"
        description={`${patient.fullName} · ${PROTOCOL_LABELS[after.protocol]} · ${formatDate(before.assessedAt)} → ${formatDate(after.assessedAt)}`}
      />
      <div className="grid gap-6">
        <section aria-label="Comparison report" className="grid gap-2">
          {report === undefined ? null : report ? (
            <ReportActions
              report={report}
              fileName={fileName}
              title={`Posture comparison: ${patient.fullName}`}
              busy={busy}
              onRegenerate={() => void create()}
            />
          ) : (
            <div>
              <Button onClick={() => void create()} disabled={busy || !images}>
                {busy ? <Spinner /> : <FileText aria-hidden />}
                Create comparison report
              </Button>
            </div>
          )}
        </section>

        <section aria-labelledby="photos-heading" className="grid gap-3">
          <h2 id="photos-heading" className="text-lg font-semibold">
            Photos
          </h2>
          {!images ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner />
              Drawing the photos…
            </div>
          ) : (
            views.map((def) => (
              <div key={def.id} className="grid gap-2">
                <h3 className="font-medium">{def.label}</h3>
                <div className="grid grid-cols-2 gap-3">
                  {(['before', 'after'] as const).map((side) => {
                    const src = images[side][def.id]
                    const assessment = side === 'before' ? before : after
                    return (
                      <figure key={side} className="grid gap-1">
                        <figcaption className="text-xs text-muted-foreground">
                          {side === 'before' ? 'Before (A)' : 'After (B)'} ·{' '}
                          {formatDate(assessment.assessedAt)}
                        </figcaption>
                        {src ? (
                          <img
                            src={src}
                            alt={`${def.label}, ${formatDate(assessment.assessedAt)}`}
                            className="max-h-[60svh] w-full rounded-lg border bg-muted object-contain"
                          />
                        ) : (
                          <p className="text-sm text-muted-foreground">No photo</p>
                        )}
                      </figure>
                    )
                  })}
                </div>
              </div>
            ))
          )}
        </section>

        <section aria-labelledby="changes-heading" className="grid gap-2">
          <h2 id="changes-heading" className="text-lg font-semibold">
            Changes
          </h2>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full table-fixed text-sm md:min-w-[40rem]">
              <caption className="sr-only">Measurements before and after</caption>
              {phone ? (
                <colgroup>
                  <col className="w-[42%]" />
                  <col className="w-[30%]" />
                  <col className="w-[28%]" />
                </colgroup>
              ) : (
                <colgroup>
                  <col className="w-[30%]" />
                  <col className="w-[21%]" />
                  <col className="w-[21%]" />
                  <col className="w-[13%]" />
                  <col className="w-[15%]" />
                </colgroup>
              )}
              <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-normal">Measurement</th>
                  {phone ? (
                    <th className="px-3 py-2 font-normal">Before (A) → after (B)</th>
                  ) : (
                    <>
                      <th className="px-3 py-2 font-normal">Before (A)</th>
                      <th className="px-3 py-2 font-normal">After (B)</th>
                    </>
                  )}
                  <th className="px-3 py-2 font-normal">Change</th>
                  {!phone && <th className="px-3 py-2 font-normal">Result</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const result = row.result ? (
                    <Badge variant="outline" className={cn(RESULT_TONE[row.result])}>
                      {CHANGE_LABEL[row.result]}
                    </Badge>
                  ) : (
                    '—'
                  )
                  return (
                    <tr key={row.key} className="border-t align-top">
                      <td className="px-3 py-2">
                        <span className="block font-medium">{row.name}</span>
                        <span className="block text-xs text-muted-foreground">{row.view}</span>
                      </td>
                      {phone ? (
                        <td className="px-3 py-2">
                          <span className="block">A: {row.before}</span>
                          <span className="block">B: {row.after}</span>
                        </td>
                      ) : (
                        <>
                          <td className="px-3 py-2">{row.before}</td>
                          <td className="px-3 py-2">{row.after}</td>
                        </>
                      )}
                      <td className="px-3 py-2">
                        {row.change}
                        {phone && <span className="mt-1 block">{result}</span>}
                      </td>
                      {!phone && <td className="px-3 py-2">{result}</td>}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">
            Change is B − A; for left/right measurements, the change in size. Changes under 1° or
            0.5 cm count as unchanged.
          </p>
        </section>
      </div>
    </>
  )
}
