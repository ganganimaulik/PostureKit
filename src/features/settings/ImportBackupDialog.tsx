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
import { Spinner } from '@/components/ui/spinner'
import type { BackupContents, ImportMode } from '@/data/backup'
import { formatDateTime } from '@/lib/format'

interface ImportBackupDialogProps {
  contents: BackupContents | null
  onClose: () => void
  onImport: (mode: ImportMode) => Promise<void>
}

/** Shows what a backup contains, then replaces or merges (docs/SPEC.md §4). */
export function ImportBackupDialog({ contents, onClose, onImport }: ImportBackupDialogProps) {
  const [busy, setBusy] = useState<ImportMode>()

  const run = async (mode: ImportMode) => {
    setBusy(mode)
    try {
      await onImport(mode)
    } finally {
      setBusy(undefined)
    }
  }

  const counts = contents?.counts
  const rows: [string, string | number][] = counts
    ? [
        ['Patients', counts.patients],
        ['Assessments', counts.assessments],
        ['Photos', counts.images],
        ['Reports', counts.reports],
        ['Movement recordings', counts.movements],
        ['Custom reference ranges', counts.referenceRanges],
        ['Clinic details', counts.settings > 0 ? 'Included' : 'None'],
      ]
    : []

  return (
    <Dialog open={contents !== null} onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Import backup</DialogTitle>
          <DialogDescription>
            {contents && `Exported ${formatDateTime(contents.manifest.exportedAt)}.`}
          </DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-right font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="grid gap-1 text-sm text-muted-foreground">
          <p>
            <strong className="text-foreground">Replace everything</strong> deletes the data in this
            browser first.
          </p>
          <p>
            <strong className="text-foreground">Merge</strong> keeps your data and adds what&apos;s
            new; anything already here is skipped.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy !== undefined}>
            Cancel
          </Button>
          <Button variant="secondary" onClick={() => run('merge')} disabled={busy !== undefined}>
            {busy === 'merge' && <Spinner />}
            Merge
          </Button>
          <Button
            variant="destructive"
            onClick={() => run('replace')}
            disabled={busy !== undefined}
          >
            {busy === 'replace' && <Spinner />}
            Replace everything
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
