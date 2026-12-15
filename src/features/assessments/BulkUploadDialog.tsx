import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { getView, type Protocol, type ViewId } from '@/core'
import { assignViews } from '@/features/capture/match-view'
import { formatBytes } from '@/lib/format'

interface BulkUploadDialogProps {
  files: File[] | null
  allowed: ViewId[]
  protocol: Protocol
  /** Views that already have a photo; guesses avoid them. */
  taken: ReadonlySet<ViewId>
  onClose: () => void
  onConfirm: (photos: { file: File; view: ViewId }[]) => void
}

/** Several photos at once (docs/SPEC.md §6): each file is assigned to a view before upload. */
export function BulkUploadDialog(props: BulkUploadDialogProps) {
  return (
    <Dialog open={props.files !== null} onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
        {props.files && <Assignments {...props} files={props.files} />}
      </DialogContent>
    </Dialog>
  )
}

function Assignments({
  files,
  allowed,
  protocol,
  taken,
  onClose,
  onConfirm,
}: BulkUploadDialogProps & { files: File[] }) {
  const [views, setViews] = useState<(ViewId | undefined)[]>(() =>
    assignViews(
      files.map((f) => f.name),
      protocol,
      taken,
      allowed,
    ),
  )
  const choose = (index: number, view: ViewId | undefined) =>
    // A view takes one photo: picking it here frees it from any other file.
    setViews((current) => current.map((v, i) => (i === index ? view : v === view ? undefined : v)))

  const photos = files.flatMap((file, i) => {
    const view = views[i]
    return view ? [{ file, view }] : []
  })

  return (
    <>
      <DialogHeader>
        <DialogTitle>Add photos</DialogTitle>
        <DialogDescription>
          Check which view each photo is. Photos set to a view that already has one replace it.
        </DialogDescription>
      </DialogHeader>
      <ul className="grid gap-2">
        {files.map((file, index) => (
          <li
            key={`${file.name}-${index}`}
            className="flex flex-wrap items-center gap-3 rounded-lg border p-2"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{file.name}</p>
              <p className="text-xs text-muted-foreground">{formatBytes(file.size)}</p>
            </div>
            <select
              aria-label={`View for ${file.name}`}
              value={views[index] ?? ''}
              onChange={(event) =>
                choose(index, (event.target.value || undefined) as ViewId | undefined)
              }
              className="h-9 rounded-lg border bg-background px-2 text-sm"
            >
              <option value="">Don&apos;t use</option>
              {allowed.map((view) => (
                <option key={view} value={view}>
                  {getView(view, protocol).label}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={() => onConfirm(photos)} disabled={photos.length === 0}>
          Add {photos.length} {photos.length === 1 ? 'photo' : 'photos'}
        </Button>
      </DialogFooter>
    </>
  )
}
