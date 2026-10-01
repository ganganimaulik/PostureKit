import { useId, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  DEFAULT_RANGES,
  formatRange,
  rangeProblems,
  type MeasurementDefinition,
  type RangeSex,
  type RangeValues,
} from '@/core'
import { referenceRangesRepo, userMessage, type StoredReferenceRange } from '@/data'
import { cn } from '@/lib/utils'
import { SEX_CELLS } from './range-cells'

const BOUNDS = [
  ['normalMin', 'Normal minimum'],
  ['normalMax', 'Normal maximum'],
  ['borderlineMin', 'Borderline minimum'],
  ['borderlineMax', 'Borderline maximum'],
] as const satisfies readonly (readonly [keyof RangeValues, string])[]

type Bound = (typeof BOUNDS)[number][0]

const UNIT = { deg: '°', cm: 'cm' } as const

const text = (value: number | undefined) => (value === undefined ? '' : String(value))

function parse(fields: Readonly<Record<Bound, string>>): RangeValues | null {
  const range: RangeValues = {}
  for (const [bound] of BOUNDS) {
    const raw = fields[bound].trim()
    if (raw === '') continue
    const value = Number(raw)
    if (!Number.isFinite(value)) return null
    range[bound] = value
  }
  return range
}

interface RangeDialogProps {
  def: MeasurementDefinition | null
  clinic: readonly StoredReferenceRange[]
  onClose: () => void
}

/** Edit or reset the clinic's range for one measurement and sex (docs/SPEC.md §5.7, §8.5). */
export function RangeDialog({ def, clinic, onClose }: RangeDialogProps) {
  return (
    <Dialog open={def !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {def && <RangeForm key={def.id} def={def} clinic={clinic} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function RangeForm({
  def,
  clinic,
  onClose,
}: {
  def: MeasurementDefinition
  clinic: readonly StoredReferenceRange[]
  onClose: () => void
}) {
  const id = useId()
  const cellFor = (sex: RangeSex) => ({
    clinicRow: clinic.find((r) => r.measurementId === def.id && r.sex === sex),
    defaultRow: DEFAULT_RANGES.find((r) => r.measurementId === def.id && r.sex === sex),
  })
  const initialFields = (sex: RangeSex): Record<Bound, string> & { note: string } => {
    const { clinicRow, defaultRow } = cellFor(sex)
    const source = clinicRow ?? defaultRow
    return {
      normalMin: text(source?.normalMin),
      normalMax: text(source?.normalMax),
      borderlineMin: text(source?.borderlineMin),
      borderlineMax: text(source?.borderlineMax),
      note: clinicRow?.note ?? '',
    }
  }
  const [sex, setSex] = useState<RangeSex>('any')
  const [fields, setFields] = useState(() => initialFields('any'))
  const [saving, setSaving] = useState(false)
  const { clinicRow, defaultRow } = cellFor(sex)
  const range = parse(fields)
  const problems = range ? rangeProblems(range, def.symmetric) : ['Limits must be numbers.']

  const pickSex = (next: RangeSex) => {
    setSex(next)
    setFields(initialFields(next))
  }

  const save = async () => {
    if (!range || problems.length > 0) return
    setSaving(true)
    try {
      const note = fields.note.trim()
      await referenceRangesRepo.set({
        measurementId: def.id,
        sex,
        ...range,
        ...(note ? { note } : {}),
      })
      toast.success(`${def.label}: range saved.`)
      onClose()
    } catch (error) {
      toast.error(userMessage(error))
    } finally {
      setSaving(false)
    }
  }

  const reset = async () => {
    try {
      await referenceRangesRepo.reset(def.id, sex)
      toast.success(
        defaultRow ? `${def.label}: back to the default.` : `${def.label}: range removed.`,
      )
      onClose()
    } catch (error) {
      toast.error(userMessage(error))
    }
  }

  const direction = def.direction
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <DialogHeader>
        <DialogTitle>{def.label}</DialogTitle>
        <DialogDescription>
          {def.symmetric
            ? `Limits are sizes in ${UNIT[def.unit]}: they apply to either direction alike.`
            : direction
              ? `Limits in ${UNIT[def.unit]}: positive is ${direction.positive}, negative is ${direction.negative}.`
              : `Limits in ${UNIT[def.unit]}.`}{' '}
          Leave a limit empty for no limit on that side.
        </DialogDescription>
      </DialogHeader>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Applies to</legend>
        <div className="flex flex-wrap gap-2">
          {SEX_CELLS.map((cell) => (
            <label
              key={cell.sex}
              className={cn(
                'flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm',
                sex === cell.sex && 'border-primary bg-muted',
              )}
            >
              <input
                type="radio"
                name={`${id}-sex`}
                checked={sex === cell.sex}
                onChange={() => pickSex(cell.sex)}
                className="size-4 accent-primary"
              />
              {cell.label}
            </label>
          ))}
        </div>
        {sex !== 'any' && (
          <p className="text-xs text-muted-foreground">
            Used for these patients instead of the all-patients range.
          </p>
        )}
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        {BOUNDS.map(([bound, label]) => (
          <div key={bound} className="grid gap-1">
            <label htmlFor={`${id}-${bound}`} className="text-sm">
              {label} ({UNIT[def.unit]})
            </label>
            <Input
              id={`${id}-${bound}`}
              type="number"
              inputMode="decimal"
              step="0.1"
              value={fields[bound]}
              onChange={(event) => setFields({ ...fields, [bound]: event.target.value })}
            />
          </div>
        ))}
      </div>

      <div className="grid gap-1">
        <label htmlFor={`${id}-note`} className="text-sm">
          Note (optional)
        </label>
        <Input
          id={`${id}-note`}
          value={fields.note}
          placeholder="e.g. agreed with our clinical lead"
          onChange={(event) => setFields({ ...fields, note: event.target.value })}
        />
      </div>

      <div className="grid gap-1 rounded-md bg-muted/50 p-3 text-xs text-muted-foreground">
        <span>
          Default: {defaultRow ? (formatRange(def, defaultRow) ?? 'none') : 'none (clinic-defined)'}
        </span>
        {defaultRow && <span>{defaultRow.sourceNote}</span>}
      </div>

      {problems.length > 0 && (
        <ul className="grid gap-1 text-sm text-destructive" aria-live="polite">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}

      <DialogFooter className="gap-2 sm:justify-between">
        {clinicRow ? (
          <Button type="button" variant="outline" onClick={() => void reset()}>
            {defaultRow ? 'Reset to default' : 'Remove range'}
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving || problems.length > 0}>
            Save range
          </Button>
        </div>
      </DialogFooter>
    </form>
  )
}
