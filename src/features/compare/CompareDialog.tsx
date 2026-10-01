import { GitCompareArrows } from 'lucide-react'
import { useId, useState } from 'react'
import { Link } from 'react-router'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { Assessment } from '@/data'
import { PROTOCOL_LABELS } from '@/features/assessments/steps'
import { formatDate } from '@/lib/format'

const label = (a: Assessment) => `${formatDate(a.assessedAt)} · ${PROTOCOL_LABELS[a.protocol]}`

/**
 * Pick two finalized assessments of one protocol to compare (docs/SPEC.md §5.4). Shown once the
 * patient has such a pair.
 */
export function CompareButton({
  patientId,
  assessments,
}: {
  patientId: string
  assessments: readonly Assessment[]
}) {
  const finalized = assessments.filter((a) => a.status === 'finalized')
  // Newest first: by default, the latest assessment that has a partner of its protocol and the
  // one before it.
  const latest = finalized.find((a) =>
    finalized.some((b) => b.id !== a.id && b.protocol === a.protocol),
  )
  const previous =
    latest && finalized.find((a) => a.id !== latest.id && a.protocol === latest.protocol)
  const [open, setOpen] = useState(false)
  const [first, setFirst] = useState(previous?.id ?? '')
  const [second, setSecond] = useState(latest?.id ?? '')
  const id = useId()
  if (!latest) return null

  const a = finalized.find((x) => x.id === first)
  const b = finalized.find((x) => x.id === second)
  const problem =
    !a || !b
      ? 'Pick two assessments.'
      : a.id === b.id
        ? 'Pick two different assessments.'
        : a.protocol !== b.protocol
          ? 'Pick two assessments of the same protocol.'
          : null

  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          setFirst(previous?.id ?? '')
          setSecond(latest.id)
          setOpen(true)
        }}
      >
        <GitCompareArrows aria-hidden />
        Compare
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Compare two assessments</DialogTitle>
            <DialogDescription>
              Finalized assessments of the same protocol. The earlier one is shown as before.
            </DialogDescription>
          </DialogHeader>
          {(
            [
              ['first', 'Assessment A', first, setFirst],
              ['second', 'Assessment B', second, setSecond],
            ] as const
          ).map(([key, text, value, set]) => (
            <div key={key} className="grid gap-1">
              <label htmlFor={`${id}-${key}`} className="text-sm font-medium">
                {text}
              </label>
              <select
                id={`${id}-${key}`}
                value={value}
                onChange={(event) => set(event.target.value)}
                className="h-9 rounded-md border bg-background px-2 text-sm"
              >
                {finalized.map((assessment) => (
                  <option key={assessment.id} value={assessment.id}>
                    {label(assessment)}
                  </option>
                ))}
              </select>
            </div>
          ))}
          {problem && <p className="text-sm text-muted-foreground">{problem}</p>}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            {problem ? (
              <Button disabled>Compare</Button>
            ) : (
              <Link
                to={`/patients/${patientId}/compare?a=${first}&b=${second}`}
                className={buttonVariants()}
                onClick={() => setOpen(false)}
              >
                Compare
              </Link>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
