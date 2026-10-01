import { ArrowRight } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { PageLoading } from '@/components/PageLoading'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@/components/ui/empty'
import { reviewView, viewsFor, type ViewDefinition } from '@/core'
import { useImage, useReferenceRanges, type AssessmentView } from '@/data'
import { LandmarkEditor } from '@/features/editor/LandmarkEditor'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'
import { useAssessmentContext } from './context'

type PhotoView = AssessmentView & { width: number; height: number }

const hasPhoto = (view: AssessmentView): view is PhotoView =>
  !!view.imageId && !!view.width && !!view.height

function ViewEditor({ definition, view }: { definition: ViewDefinition; view: PhotoView }) {
  const { assessment, patient } = useAssessmentContext()
  const image = useImage(view.imageId)
  const overrides = useReferenceRanges()
  const phone = useIsMobile()
  if (image === undefined || overrides === undefined) return <PageLoading />
  if (!image) return <p className="text-sm">The photo is missing.</p>
  return (
    <LandmarkEditor
      view={view}
      definition={definition}
      image={image}
      sex={patient?.sex ?? 'unspecified'}
      heightCm={patient?.heightCm ?? null}
      overrides={overrides}
      readOnly={phone || assessment.status === 'finalized'}
    />
  )
}

/** /assessments/:id/analyse: the landmark editor per view (docs/SPEC.md §5.5 step 3, §9). */
export function AnalyseStep() {
  const { assessment, views } = useAssessmentContext()
  const [params, setParams] = useSearchParams()
  const byView = new Map(views.map((v) => [v.view, v]))
  const available = viewsFor(assessment.protocol).flatMap((definition) => {
    const view = byView.get(definition.id)
    return view && hasPhoto(view) && !view.excludedReason ? [{ definition, view }] : []
  })

  if (available.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>No photos to analyse yet</EmptyTitle>
          <EmptyDescription>Add at least one photo on the capture step.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link to={`/assessments/${assessment.id}/capture`} className={buttonVariants()}>
            Go to capture
          </Link>
        </EmptyContent>
      </Empty>
    )
  }

  const current = available.find((a) => a.definition.id === params.get('view')) ?? available[0]
  return (
    <>
      <div role="tablist" aria-label="Views" className="mb-4 flex flex-wrap gap-2">
        {available.map(({ definition, view }) => {
          const { toReview } = reviewView(definition.id, view.landmarks)
          const selected = definition.id === current?.definition.id
          return (
            <button
              key={definition.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setParams({ view: definition.id }, { replace: true })}
              className={cn(
                'inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm',
                selected ? 'border-primary bg-muted font-medium' : 'hover:bg-muted/60',
              )}
            >
              {definition.label}
              <Badge variant={toReview.length === 0 ? 'default' : 'secondary'}>
                {toReview.length === 0 ? 'Complete' : `${toReview.length} to review`}
              </Badge>
            </button>
          )
        })}
      </div>
      {current && (
        <div role="tabpanel" aria-label={current.definition.label}>
          <ViewEditor key={current.view.id} definition={current.definition} view={current.view} />
        </div>
      )}
      <div className="mt-6 flex justify-end">
        <Link to={`/assessments/${assessment.id}/review`} className={buttonVariants()}>
          Continue to review
          <ArrowRight aria-hidden />
        </Link>
      </div>
    </>
  )
}
