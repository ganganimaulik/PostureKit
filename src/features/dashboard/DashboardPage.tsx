import { ChevronRight, ClipboardList, FileCheck2, Plus } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { PageLoading } from '@/components/PageLoading'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { useDraftSummaries, useRecentFinalized, type AssessmentSummary } from '@/data'
import { protocolLabel } from '@/core'
import { formatDate } from '@/lib/format'
import { draftProgress } from './progress'

const RECENT = 8

const NEXT_LABEL = { capture: 'Add photos', analyse: 'Check landmarks', review: 'Review' } as const

function who({ patient }: AssessmentSummary): string {
  return patient ? `${patient.fullName} · ${patient.patientCode}` : 'Unknown patient'
}

function Drafts({ drafts }: { drafts: readonly AssessmentSummary[] }) {
  if (drafts.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ClipboardList aria-hidden />
          </EmptyMedia>
          <EmptyTitle>No drafts</EmptyTitle>
          <EmptyDescription>
            Assessments you start appear here until they are finalized.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return (
    <ul className="divide-y" aria-label="Drafts to finish">
      {drafts.map((summary) => {
        const { assessment } = summary
        const progress = draftProgress(assessment.protocol, summary.views, assessment.focus)
        return (
          <li key={assessment.id}>
            <Link
              to={`/assessments/${assessment.id}/${progress.next}`}
              className="flex items-center gap-3 py-3 text-sm hover:bg-muted/40"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{who(summary)}</span>
                <span className="block text-muted-foreground">
                  {protocolLabel(assessment)} · {formatDate(assessment.assessedAt)} ·{' '}
                  {progress.total
                    ? `${progress.ready} of ${progress.total} views ready`
                    : 'No photos yet'}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1 text-primary">
                {NEXT_LABEL[progress.next]}
                <ChevronRight className="size-4" aria-hidden />
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

function Recent({ recent }: { recent: readonly AssessmentSummary[] }) {
  if (recent.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FileCheck2 aria-hidden />
          </EmptyMedia>
          <EmptyTitle>No finalized assessments yet</EmptyTitle>
          <EmptyDescription>Finalized assessments appear here, newest first.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return (
    <ul className="divide-y" aria-label="Recent assessments">
      {recent.map((summary) => {
        const { assessment } = summary
        return (
          <li key={assessment.id}>
            <Link
              to={`/assessments/${assessment.id}/review`}
              className="flex items-center gap-3 py-3 text-sm hover:bg-muted/40"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{who(summary)}</span>
                <span className="block text-muted-foreground">
                  {protocolLabel(assessment)} · {formatDate(assessment.assessedAt)}
                </span>
              </span>
              <Badge>Finalized</Badge>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

/** docs/SPEC.md §5.3: drafts to finish, recent assessments, new assessment. */
export function DashboardPage() {
  const drafts = useDraftSummaries()
  const recent = useRecentFinalized(RECENT)
  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Drafts to finish and recent assessments."
        actions={
          <Link to="/assessments/new" className={buttonVariants()}>
            <Plus aria-hidden />
            New assessment
          </Link>
        }
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Drafts to finish</h2>
            </CardTitle>
            <CardDescription>Carry on where you left off.</CardDescription>
          </CardHeader>
          <CardContent>
            {drafts === undefined ? <PageLoading /> : <Drafts drafts={drafts} />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Recent assessments</h2>
            </CardTitle>
            <CardDescription>The last {RECENT} finalized.</CardDescription>
          </CardHeader>
          <CardContent>
            {recent === undefined ? <PageLoading /> : <Recent recent={recent} />}
          </CardContent>
        </Card>
      </div>
    </>
  )
}
