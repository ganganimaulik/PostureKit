import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { ViewDefinition } from '@/core'

const COMMON_REASONS = ["Patient can't stand unaided", 'Not needed for this patient'] as const

interface ExcludeViewDialogProps {
  view: ViewDefinition | null
  onClose: () => void
  onExclude: (reason: string) => Promise<void>
}

/** Exclude a view with a reason (docs/SPEC.md §5.5), e.g. the patient can't stand unaided. */
export function ExcludeViewDialog({ view, onClose, onExclude }: ExcludeViewDialogProps) {
  const id = useId()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    if (!reason.trim()) return
    setBusy(true)
    try {
      await onExclude(reason.trim())
      setReason('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={view !== null} onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <DialogHeader>
            <DialogTitle>Exclude the {view?.label.toLowerCase()} view?</DialogTitle>
            <DialogDescription>
              Its measurements are left out. You can include it again later.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor={id}>Reason</Label>
            <Textarea id={id} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              {COMMON_REASONS.map((common) => (
                <Button
                  key={common}
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setReason(common)}
                >
                  {common}
                </Button>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={!reason.trim() || busy}>
              Exclude view
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
