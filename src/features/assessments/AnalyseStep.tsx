import { RefreshCw, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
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
import { Label } from '@/components/ui/label'
import { reviewView, viewsFor, type ViewDefinition } from '@/core'
import { useImage, userMessage, viewsRepo, type AssessmentView } from '@/data'
import { LandmarkOverlay, MarkerIcon } from '@/features/editor/LandmarkOverlay'
import { MARKER, markerKind, type MarkerKind } from '@/features/editor/markers'
import { cn } from '@/lib/utils'
import { loadPoseEstimator, mergeRerun, postprocessPose } from '@/pose'
import { useAssessmentContext } from './context'

const SOURCE_LABELS = { ai: 'AI', estimated: 'Estimated', manual: 'Manual' } as const

/** Re-run AI on the stored photo (docs/SPEC.md §7): only unconfirmed landmarks are replaced. */
async function rerunAi(view: AssessmentView, image: Blob): Promise<void> {
  const bitmap = await createImageBitmap(image)
  try {
    const estimator = await loadPoseEstimator()
    const poses = await estimator.detectImage(bitmap, { view: view.view })
    const size = { width: view.width ?? bitmap.width, height: view.height ?? bitmap.height }
    const fresh = postprocessPose(view.view, poses, size).landmarks
    await viewsRepo.updateLandmarks(view.id, mergeRerun(view.landmarks, fresh))
  } finally {
    bitmap.close()
  }
}

function ViewAnalysis({ definition, view }: { definition: ViewDefinition; view: AssessmentView }) {
  const image = useImage(view.imageId)
  const [showLabels, setShowLabels] = useState(true)
  const [confirmRerun, setConfirmRerun] = useState(false)
  const [rerunning, setRerunning] = useState(false)
  const byId = new Map(view.landmarks.map((l) => [l.id, l]))

  if (image === undefined) return <PageLoading />
  if (!image || !view.width || !view.height) return <p className="text-sm">The photo is missing.</p>

  const rerun = async () => {
    setConfirmRerun(false)
    setRerunning(true)
    try {
      await rerunAi(view, image)
      toast.success('Unconfirmed landmarks updated.')
    } catch (error) {
      toast.error(userMessage(error))
    } finally {
      setRerunning(false)
    }
  }

  const facing = view.calibration.anteriorSign
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(18rem,2fr)]">
      <LandmarkOverlay
        image={image}
        width={view.width}
        height={view.height}
        landmarks={view.landmarks}
        showLabels={showLabels}
        alt={`${definition.label} photo with landmarks`}
      />
      <div className="grid content-start gap-4">
        <ul className="grid gap-1 text-sm" aria-label="Marker key">
          {(Object.keys(MARKER) as MarkerKind[]).map((kind) => (
            <li key={kind} className="flex items-center gap-2">
              <MarkerIcon kind={kind} />
              {MARKER[kind].label}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-4">
          <Label className="font-normal">
            <input
              type="checkbox"
              checked={showLabels}
              onChange={(event) => setShowLabels(event.target.checked)}
              className="size-4 accent-primary"
            />
            Show labels
          </Label>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setConfirmRerun(true)}
            disabled={rerunning}
          >
            <RefreshCw aria-hidden className={cn(rerunning && 'animate-spin')} />
            Re-run AI
          </Button>
        </div>
        {facing !== undefined && (
          <p className="text-sm text-muted-foreground">
            Patient faces image-{facing === 1 ? 'right' : 'left'}.
          </p>
        )}
        {(view.captureWarnings ?? []).length > 0 && (
          <ul className="grid gap-1 text-sm" aria-label="Photo check warnings">
            {view.captureWarnings?.map((warning) => (
              <li key={warning.code} className="flex items-start gap-2 text-amber-800">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                {warning.message}
              </li>
            ))}
          </ul>
        )}
        <table className="w-full text-sm">
          <caption className="mb-2 text-left font-medium">Landmarks</caption>
          <thead className="text-left text-muted-foreground">
            <tr>
              <th className="py-1 font-normal">Landmark</th>
              <th className="py-1 font-normal">Source</th>
              <th className="py-1 font-normal">Status</th>
            </tr>
          </thead>
          <tbody>
            {definition.landmarks.map((def) => {
              const landmark = byId.get(def.id)
              return (
                <tr key={def.id} className="border-t">
                  <td className="py-1.5 pr-2">
                    {def.label}
                    {!def.required && <span className="text-muted-foreground"> (optional)</span>}
                  </td>
                  <td className="py-1.5 pr-2">
                    {landmark
                      ? `${SOURCE_LABELS[landmark.source]}${
                          landmark.confidence !== undefined
                            ? ` ${Math.round(landmark.confidence * 100)} %`
                            : ''
                        }`
                      : '—'}
                  </td>
                  <td className="py-1.5">
                    {landmark ? (
                      <span className="flex items-center gap-1.5">
                        <MarkerIcon kind={markerKind(landmark)} size={10} />
                        {landmark.confirmed ? 'Confirmed' : 'To review'}
                      </span>
                    ) : (
                      'Not placed'
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <AlertDialog open={confirmRerun} onOpenChange={setConfirmRerun}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Re-run AI on this photo?</AlertDialogTitle>
            <AlertDialogDescription>
              Landmarks you haven&apos;t confirmed move to the new AI positions. Confirmed ones stay
              where they are.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button onClick={() => void rerun()}>Re-run AI</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

/** /assessments/:id/analyse: read-only landmark preview (M3; the editor arrives in M4). */
export function AnalyseStep() {
  const { assessment, views } = useAssessmentContext()
  const [params, setParams] = useSearchParams()
  const byView = new Map(views.map((v) => [v.view, v]))
  const available = viewsFor(assessment.protocol).flatMap((definition) => {
    const view = byView.get(definition.id)
    return view?.imageId && !view.excludedReason ? [{ definition, view }] : []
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
          <p className="mb-4 text-sm text-muted-foreground">
            Check where each landmark was placed. Editing them comes next.
          </p>
          <ViewAnalysis key={current.view.id} definition={current.definition} view={current.view} />
        </div>
      )}
    </>
  )
}
