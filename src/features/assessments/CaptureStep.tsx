import { ArrowRight, FileImage, Info, Lock } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button, buttonVariants } from '@/components/ui/button'
import { viewsFor, type ViewDefinition, type ViewId } from '@/core'
import { userMessage, viewsRepo } from '@/data'
import { CameraDialog } from '@/features/capture/CameraDialog'
import { HEEL_GUIDANCE, SETUP_GUIDANCE } from '@/features/capture/guidance'
import { processPhoto, STAGE_LABELS, type ProcessStage } from '@/features/capture/process-photo'
import { PHOTO_TYPES, UnsupportedImageError } from '@/lib/image'
import { cn } from '@/lib/utils'
import { describePoseStatus, loadPoseEstimator, usePoseStatus } from '@/pose'
import { useAssessmentContext } from './context'
import { BulkUploadDialog } from './BulkUploadDialog'
import { ExcludeViewDialog } from './ExcludeViewDialog'
import { ViewCaptureCard } from './ViewCaptureCard'

const errorMessage = (error: unknown) =>
  error instanceof UnsupportedImageError ? error.message : userMessage(error)

/** /assessments/:id/capture (docs/SPEC.md §5.5 step 2, §6). */
export function CaptureStep() {
  const { assessment, views } = useAssessmentContext()
  const definitions = viewsFor(assessment.protocol)
  const byView = new Map(views.map((v) => [v.view, v]))
  const poseStatus = usePoseStatus()
  const [stages, setStages] = useState<Partial<Record<ViewId, ProcessStage>>>({})
  const [camera, setCamera] = useState<ViewDefinition | null>(null)
  const [excluding, setExcluding] = useState<ViewDefinition | null>(null)
  const [bulkFiles, setBulkFiles] = useState<File[] | null>(null)
  const bulkInput = useRef<HTMLInputElement>(null)

  // Start downloading the pose model while the clinician sets up the camera.
  useEffect(() => {
    if (assessment.status === 'draft') void loadPoseEstimator().catch(() => {})
  }, [assessment.status])

  const setStage = (view: ViewId, stage?: ProcessStage) =>
    setStages((current) => {
      const next = { ...current }
      if (stage) next[view] = stage
      else delete next[view]
      return next
    })

  const process = async (view: ViewId, source: Blob | HTMLCanvasElement) => {
    setStage(view, 'preparing')
    try {
      const result = await processPhoto({
        assessmentId: assessment.id,
        view,
        source,
        onStage: (stage) => setStage(view, stage),
      })
      if (import.meta.env.DEV) {
        console.info(
          `[pose] ${view}: ${Math.round(result.detectMs)} ms, ${result.personCount} found`,
        )
      }
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setStage(view)
    }
  }

  const stageLabel = (stage: ProcessStage | undefined) =>
    !stage
      ? null
      : stage === 'loading-model' && poseStatus.state === 'loading'
        ? describePoseStatus(poseStatus)
        : STAGE_LABELS[stage]

  const captured = views.filter((v) => v.imageId && !v.excludedReason).length
  const finalized = assessment.status === 'finalized'

  return (
    <>
      {finalized && (
        <Alert className="mb-4">
          <Lock aria-hidden />
          <AlertTitle>This assessment is finalized</AlertTitle>
          <AlertDescription>Reopen it to change its photos.</AlertDescription>
        </Alert>
      )}
      <details className="mb-4 rounded-lg border p-3 text-sm">
        <summary className="cursor-pointer font-medium">
          <Info className="mr-1 inline size-4 align-text-bottom" aria-hidden />
          Camera setup
        </summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
          {SETUP_GUIDANCE[assessment.protocol].map((line) => (
            <li key={line}>{line}</li>
          ))}
          {assessment.protocol === 'standing' && <li>{HEEL_GUIDANCE}</li>}
        </ul>
      </details>

      {poseStatus.state === 'error' && (
        <Alert className="mb-4">
          <AlertTitle>Pose detection isn&apos;t available</AlertTitle>
          <AlertDescription>
            {poseStatus.message} Photos can still be added; their landmarks start from a template.
          </AlertDescription>
        </Alert>
      )}

      <div className={cn('mb-4 flex flex-wrap items-center gap-2', finalized && 'hidden')}>
        {/* Opened by the button below, so hidden from assistive tech and the tab order. */}
        <input
          ref={bulkInput}
          type="file"
          multiple
          accept={PHOTO_TYPES.join(',')}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            const files = [...(event.target.files ?? [])]
            event.target.value = ''
            if (files.length > 0) setBulkFiles(files)
          }}
        />
        <Button variant="outline" onClick={() => bulkInput.current?.click()}>
          <FileImage aria-hidden />
          Add several photos
        </Button>
        <p className="text-sm text-muted-foreground">
          Or drop a photo on a view. JPEG, PNG or WebP.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {definitions.map((definition) => (
          <ViewCaptureCard
            key={definition.id}
            definition={definition}
            view={byView.get(definition.id)}
            busy={stageLabel(stages[definition.id])}
            onCamera={() => setCamera(definition)}
            onFile={(file) => void process(definition.id, file)}
            onExclude={() => setExcluding(definition)}
            onInclude={() =>
              void viewsRepo
                .setExcluded(assessment.id, definition.id, null)
                .catch((error: unknown) => toast.error(userMessage(error)))
            }
            readOnly={finalized}
          />
        ))}
      </div>

      <div className="mt-6 flex justify-end">
        {captured > 0 ? (
          <Link to={`/assessments/${assessment.id}/analyse`} className={buttonVariants()}>
            Continue to analyse
            <ArrowRight aria-hidden />
          </Link>
        ) : (
          <Button disabled>
            Continue to analyse
            <ArrowRight aria-hidden />
          </Button>
        )}
      </div>

      <CameraDialog
        view={camera}
        protocol={assessment.protocol}
        onClose={() => setCamera(null)}
        onCapture={(frame) => {
          const view = camera
          setCamera(null)
          if (view) void process(view.id, frame)
        }}
      />
      <ExcludeViewDialog
        view={excluding}
        onClose={() => setExcluding(null)}
        onExclude={async (reason) => {
          if (!excluding) return
          try {
            await viewsRepo.setExcluded(assessment.id, excluding.id, reason)
            setExcluding(null)
          } catch (error) {
            toast.error(userMessage(error))
          }
        }}
      />
      <BulkUploadDialog
        files={bulkFiles}
        protocol={assessment.protocol}
        taken={new Set(views.filter((v) => v.imageId).map((v) => v.view))}
        onClose={() => setBulkFiles(null)}
        onConfirm={(photos) => {
          setBulkFiles(null)
          void (async () => {
            // One at a time: the model loads once and writes stay in order.
            for (const { file, view } of photos) await process(view, file)
          })()
        }}
      />
    </>
  )
}
