import { FileText, Lock } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { PageLoading } from '@/components/PageLoading'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Spinner } from '@/components/ui/spinner'
import { reportsRepo, useLatestReport, userMessage, useSettings } from '@/data'
import { useAssessmentContext } from '@/features/assessments/context'
import { annotatedImages, logoDataUrl, reportFileName } from './build'
import { ReportActions, ReportPreview } from './ReportActions'
import { buildReport } from './report-model'

/** /assessments/:id/report: preview, download, share, regenerate (docs/SPEC.md §5.5, §10). */
export function ReportStep() {
  const { assessment, patient, views } = useAssessmentContext()
  const settings = useSettings()
  const report = useLatestReport(assessment.id)
  const [busy, setBusy] = useState<string | null>(null)

  if (assessment.status !== 'finalized') {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Lock aria-hidden />
          </EmptyMedia>
          <EmptyTitle>Finalize the assessment first</EmptyTitle>
          <EmptyDescription>Reports are made from finalized results.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link to={`/assessments/${assessment.id}/review`} className={buttonVariants()}>
            Go to review
          </Link>
        </EmptyContent>
      </Empty>
    )
  }
  if (report === undefined || settings === undefined) return <PageLoading />

  const fileName = reportFileName(patient?.patientCode, assessment.assessedAt)
  const title = `Posture report: ${patient?.fullName ?? 'patient'}`

  const create = async () => {
    try {
      setBusy('Drawing the photos…')
      const images = await annotatedImages(assessment, views)
      setBusy('Building the PDF…')
      const model = buildReport({
        assessment,
        patient,
        clinic: settings,
        views,
        images,
        logo: await logoDataUrl(settings),
      })
      const { renderAssessmentPdf } = await import('./pdf/render')
      const pdf = await renderAssessmentPdf(model)
      await reportsRepo.save({ assessmentId: assessment.id, pdf })
      toast.success('Report ready.')
    } catch (error) {
      toast.error(userMessage(error))
    } finally {
      setBusy(null)
    }
  }

  if (!report) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FileText aria-hidden />
          </EmptyMedia>
          <EmptyTitle>No report yet</EmptyTitle>
          <EmptyDescription>
            The PDF has the clinic header, the annotated photos, every measurement with its
            reference and status, and the notes. It stays on this device until you share it.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button onClick={() => void create()} disabled={busy !== null}>
            {busy ? <Spinner /> : <FileText aria-hidden />}
            {busy ?? 'Create report'}
          </Button>
        </EmptyContent>
      </Empty>
    )
  }

  return (
    <div className="grid gap-4">
      <ReportActions
        report={report}
        fileName={fileName}
        title={title}
        busy={busy !== null}
        onRegenerate={() => void create()}
      />
      {busy && (
        <output className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner />
          {busy}
        </output>
      )}
      <ReportPreview report={report} title="Report preview" />
    </div>
  )
}
