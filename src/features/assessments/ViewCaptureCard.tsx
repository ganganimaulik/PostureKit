import { Ban, Camera, CircleCheck, ImageUp, TriangleAlert, Undo2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { BlobImage } from '@/components/BlobImage'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import type { ViewDefinition } from '@/core'
import { useImage, type AssessmentView } from '@/data'
import { PHOTO_TYPES } from '@/lib/image'
import { cn } from '@/lib/utils'

interface ViewCaptureCardProps {
  definition: ViewDefinition
  view: AssessmentView | undefined
  /** What's happening while the photo is processed, or null. */
  busy: string | null
  onCamera: () => void
  onFile: (file: File) => void
  onExclude: () => void
  onInclude: () => void
  /** Finalized: the photo and its check only. */
  readOnly?: boolean
}

function Thumbnail({ imageId, label }: { imageId: string; label: string }) {
  const image = useImage(imageId)
  if (!image) return <Spinner aria-hidden />
  // Pinned to the box: as a grid item the image would size the row to its natural height.
  return (
    <BlobImage
      blob={image}
      alt={`${label} photo`}
      className="absolute inset-0 h-full w-full object-contain"
    />
  )
}

/** One view on the capture step (docs/SPEC.md §5.5 step 2). */
export function ViewCaptureCard({
  definition,
  view,
  busy,
  onCamera,
  onFile,
  onExclude,
  onInclude,
  readOnly = false,
}: ViewCaptureCardProps) {
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const excluded = !!view?.excludedReason
  const captured = !!view?.imageId
  const warnings = view?.captureWarnings ?? []
  const status = excluded ? 'Excluded' : captured ? 'Photo added' : 'No photo yet'

  return (
    <Card
      data-view={definition.id}
      onDragOver={(event) => {
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault()
        setDragging(false)
        const file = event.dataTransfer.files[0]
        if (file && !busy && !readOnly) onFile(file)
      }}
      className={cn(dragging && 'ring-2 ring-primary')}
    >
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          <h3>{definition.label}</h3>
          {definition.optional && <Badge variant="outline">Optional</Badge>}
          <Badge variant={captured && !excluded ? 'default' : 'secondary'} className="ml-auto">
            {status}
          </Badge>
        </CardTitle>
        <CardDescription>{definition.instruction}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="relative grid h-56 place-items-center overflow-hidden rounded-lg border bg-muted/40">
          {captured && view?.imageId ? (
            <Thumbnail imageId={view.imageId} label={definition.label} />
          ) : (
            <Camera className="size-8 text-muted-foreground" aria-hidden />
          )}
          {busy && (
            <output className="absolute inset-0 grid place-items-center bg-background/80 p-4 text-center text-sm">
              <span className="flex items-center gap-2">
                <Spinner aria-hidden />
                {busy}
              </span>
            </output>
          )}
        </div>

        {excluded ? (
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <Ban className="mt-0.5 size-4 shrink-0" aria-hidden />
            Excluded: {view?.excludedReason}
          </p>
        ) : captured && !busy ? (
          warnings.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-emerald-700">
              <CircleCheck className="size-4 shrink-0" aria-hidden />
              Photo check passed.
            </p>
          ) : (
            <ul className="grid gap-1 text-sm" aria-label="Photo check warnings">
              {warnings.map((warning) => (
                <li key={warning.code} className="flex items-start gap-2 text-amber-800">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>
                    <span className="sr-only">Warning: </span>
                    {warning.message}
                  </span>
                </li>
              ))}
            </ul>
          )
        ) : null}
      </CardContent>
      <CardFooter className={cn('flex flex-wrap gap-2', readOnly && 'hidden')}>
        {excluded ? (
          <Button variant="outline" onClick={onInclude}>
            <Undo2 aria-hidden />
            Include again
          </Button>
        ) : (
          <>
            <Button onClick={onCamera} disabled={!!busy}>
              <Camera aria-hidden />
              {captured ? 'Retake' : 'Use camera'}
            </Button>
            {/* Opened by the button below, so hidden from assistive tech and the tab order. */}
            <input
              ref={input}
              type="file"
              accept={PHOTO_TYPES.join(',')}
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) onFile(file)
              }}
            />
            <Button variant="outline" onClick={() => input.current?.click()} disabled={!!busy}>
              <ImageUp aria-hidden />
              {captured ? 'Replace photo' : 'Upload photo'}
            </Button>
            <Button variant="ghost" onClick={onExclude} disabled={!!busy}>
              <Ban aria-hidden />
              Exclude
            </Button>
          </>
        )}
      </CardFooter>
    </Card>
  )
}
