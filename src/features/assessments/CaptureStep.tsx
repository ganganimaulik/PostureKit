import { ArrowRight, ScanLine, FileImage, Info, Lock } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button, buttonVariants } from '@/components/ui/button'
import { POSTURES, PROTOCOLS, selectedViews, type ViewDefinition, type ViewId } from '@/core'
import { userMessage, viewsRepo } from '@/data'
import { CameraDialog } from '@/features/capture/CameraDialog'
import { HEEL_GUIDANCE, SETUP_GUIDANCE } from '@/features/capture/guidance'
import { blocksPreview, previewMeasurements } from '@/features/capture/live-results'
import { viewInputs } from '@/features/review/results'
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
  const definitions = selectedViews(assessment)
  const byView = new Map(views.map((v) => [v.view, v]))
  const poseStatus = usePoseStatus()
  const [stages, setStages] = useState<Partial<Record<ViewId, ProcessStage>>>({})
  const [camera, setCamera] = useState<ViewDefinition | null>(null)
  const [live, setLive] = useState<{
    queue: ViewDefinition[]
    total: number
    manual?: ViewId
    error?: string
  } | null>(null)
  const [showSummary, setShowSummary] = useState(false)
  const [excluding, setExcluding] = useState<ViewDefinition | null>(null)
  const [bulkFiles, setBulkFiles] = useState<File[] | null>(null)
  const [batchProgress, setBatchProgress] = useState<string | null>(null)
  const processing = !!batchProgress || Object.keys(stages).length > 0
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
      return errorMessage(error)
    } finally {
      setStage(view)
    }
  }

  const addPhoto = async (view: ViewId, source: Blob | HTMLCanvasElement) => {
    const error = await process(view, source)
    if (error) toast.error(error)
  }

  const stageLabel = (stage: ProcessStage | undefined) =>
    !stage
      ? null
      : stage === 'loading-model' && poseStatus.state === 'loading'
        ? describePoseStatus(poseStatus)
        : STAGE_LABELS[stage]

  const captured = views.filter((v) => v.imageId && !v.excludedReason).length
  const finalized = assessment.status === 'finalized'
  const pending = definitions.filter(
    (d) => !d.optional && !byView.get(d.id)?.imageId && !byView.get(d.id)?.excludedReason,
  )
  const saving = live?.queue.find((d) => stages[d.id])
  const current = saving ?? live?.queue.find((d) => d.id === live.manual) ?? live?.queue[0]
  const summary =
    showSummary && !finalized
      ? viewInputs(views).flatMap((input) => {
          const saved = byView.get(input.view)
          const definition = definitions.find((d) => d.id === input.view)
          if (input.excluded || !definition || definition.optional) return []
          const measurements = saved?.captureWarnings?.some(blocksPreview)
            ? []
            : previewMeasurements(input).filter(
                (row) => !assessment.focus || assessment.focus.keys.includes(row.key),
              )
          return [{ label: definition.label, measurements }]
        })
      : []

  const captureLive = async (frame: HTMLCanvasElement, id: ViewId) => {
    if (!live || processing || !pending.some((d) => d.id === id)) return
    const error = await process(id, frame)
    setLive((session) => {
      if (session !== live) return session
      if (error) return { ...session, error }
      const queue = session.queue.filter((d) => d.id !== id)
      return queue.length ? { queue, total: session.total } : null
    })
    if (!error) setShowSummary(true)
  }

  return (
    <>
      {finalized && (
        <Alert className="mb-4">
          <Lock aria-hidden />
          <AlertTitle>This assessment is finalized</AlertTitle>
          <AlertDescription>Reopen it to change its photos.</AlertDescription>
        </Alert>
      )}
      {!finalized && pending.length > 0 && (
        <section className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
          <div>
            <h2 className="font-semibold">Quick Live Assessment</h2>
            <p className="text-sm text-foreground/80">
              See preliminary angles as the patient moves. Capture {pending.length} remaining{' '}
              {pending.length === 1 ? 'view' : 'views'} without closing the camera.
            </p>
          </div>
          <Button
            disabled={processing}
            onClick={() => setLive({ queue: pending, total: pending.length })}
          >
            <ScanLine aria-hidden />
            Start Quick Live
          </Button>
        </section>
      )}
      {summary.length > 0 && (
        <section className="mb-5 rounded-xl border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Preliminary measurements</h2>
            <Link
              className={buttonVariants({ variant: 'outline' })}
              to={`/assessments/${assessment.id}/analyse`}
            >
              Edit landmarks <ArrowRight aria-hidden />
            </Link>
          </div>
          <p className="text-sm text-muted-foreground">
            From saved photos. You can adjust landmarks in Analyse.
          </p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {summary.map((group) => (
              <div key={group.label}>
                <h3 className="text-sm font-medium">{group.label}</h3>
                {group.measurements.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    No reliable readings. Check the photo below or retake it.
                  </p>
                )}
                <dl>
                  {group.measurements.map((m) => (
                    <div className="flex justify-between gap-2 border-t py-1 text-sm" key={m.key}>
                      <dt>{m.label}</dt>
                      <dd className="text-right tabular-nums">{m.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </section>
      )}
      {!finalized && <h2 className="mb-2 font-semibold">Detailed Assessment</h2>}
      <details className="mb-4 rounded-lg border p-3 text-sm">
        <summary className="cursor-pointer font-medium">
          <Info className="mr-1 inline size-4 align-text-bottom" aria-hidden />
          Camera setup
        </summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
          {POSTURES.filter((p) => definitions.some((d) => d.protocol === p)).map((posture) => (
            <li key={posture}>
              <strong>{PROTOCOLS[posture].label}</strong> {SETUP_GUIDANCE[posture].join(' ')}{' '}
              {posture === 'standing' &&
                definitions.some((d) => d.kind === 'feet') &&
                HEEL_GUIDANCE}
            </li>
          ))}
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
        <Button variant="outline" disabled={processing} onClick={() => bulkInput.current?.click()}>
          <FileImage aria-hidden />
          Add several photos
        </Button>
        <p className="text-sm text-muted-foreground">
          {batchProgress ? (
            <output>{batchProgress}</output>
          ) : (
            'Or drop a photo on a view. JPEG, PNG or WebP.'
          )}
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
            onFile={(file) => void addPhoto(definition.id, file)}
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

      <div className="mt-6 flex flex-wrap justify-end gap-2">
        {captured > 0 && !processing ? (
          <>
            <Link
              to={`/assessments/${assessment.id}/analyse`}
              className={buttonVariants({ variant: pending.length ? 'default' : 'outline' })}
            >
              Continue to analyse
              <ArrowRight aria-hidden />
            </Link>
            {pending.length === 0 && (
              <Link to={`/assessments/${assessment.id}/review`} className={buttonVariants()}>
                Continue to review <ArrowRight aria-hidden />
              </Link>
            )}
          </>
        ) : (
          <Button disabled>
            Continue to analyse
            <ArrowRight aria-hidden />
          </Button>
        )}
      </div>

      <CameraDialog
        view={finalized ? null : (current ?? camera)}
        live={
          live && current
            ? {
                focus: assessment.focus,
                step: live.total - live.queue.length + 1,
                total: live.total,
                queue: live.queue,
                manual: current.kind === 'feet' ? current.id : live.manual,
                select: (manual) => setLive({ ...live, manual, error: undefined }),
                busy: stageLabel(stages[current.id]),
                error: live.error,
              }
            : undefined
        }
        onClose={() => {
          setCamera(null)
          setLive(null)
        }}
        onCapture={(frame, id) => {
          if (live) return void captureLive(frame, id)
          const view = camera
          setCamera(null)
          if (view) void addPhoto(view.id, frame)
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
        allowed={definitions.map((d) => d.id)}
        protocol={assessment.protocol}
        taken={new Set(views.filter((v) => v.imageId).map((v) => v.view))}
        onClose={() => setBulkFiles(null)}
        onConfirm={(photos) => {
          setBulkFiles(null)
          void (async () => {
            // One at a time: the model loads once and writes stay in order.
            try {
              for (const [index, { file, view }] of photos.entries()) {
                setBatchProgress(`Processing photo ${index + 1} of ${photos.length}…`)
                await addPhoto(view, file)
              }
            } finally {
              setBatchProgress(null)
            }
          })()
        }}
      />
    </>
  )
}
