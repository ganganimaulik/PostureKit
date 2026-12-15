import { Info, Pencil } from 'lucide-react'
import { useState } from 'react'
import { PageLoading } from '@/components/PageLoading'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  POSTURES,
  DEFAULT_RANGES,
  CLINIC_RANGE_EVIDENCE,
  formatRange,
  measurementsFor,
  REGIONS,
  type MeasurementDefinition,
  type Protocol,
  type RangeValues,
} from '@/core'
import { useReferenceRanges, type StoredReferenceRange } from '@/data'
import { PROTOCOL_LABELS } from '@/features/assessments/steps'
import { RangeDialog } from './RangeDialog'
import { SEX_CELLS } from './range-cells'

/** "≥ 50°, borderline ≥ 48°" */
function rangeText(def: MeasurementDefinition, range: RangeValues): string {
  const normal = formatRange(def, range) ?? 'no normal limits'
  const { borderlineMin, borderlineMax } = range
  if (borderlineMin === undefined && borderlineMax === undefined) return normal
  const borderline = formatRange(def, {
    normalMin: borderlineMin ?? range.normalMin,
    normalMax: borderlineMax ?? range.normalMax,
  })
  return borderline ? `${normal}, borderline ${borderline}` : normal
}

function MeasurementRanges({
  def,
  clinic,
  onEdit,
}: {
  def: MeasurementDefinition
  clinic: readonly StoredReferenceRange[]
  onEdit: () => void
}) {
  const evidence = CLINIC_RANGE_EVIDENCE[def.id]
  const cells = SEX_CELLS.flatMap((cell) => {
    const clinicRow = clinic.find((r) => r.measurementId === def.id && r.sex === cell.sex)
    const defaultRow = DEFAULT_RANGES.find((r) => r.measurementId === def.id && r.sex === cell.sex)
    // Men and women fall back to the all-patients range, so only show them when set.
    if (cell.sex !== 'any' && !clinicRow && !defaultRow) return []
    return [{ ...cell, clinicRow, defaultRow }]
  })
  return (
    <li className="grid gap-2 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="font-medium">{def.label}</h4>
          <p className="text-xs text-muted-foreground">{def.definition}</p>
        </div>
        <Button variant="outline" size="sm" onClick={onEdit} aria-label={`Edit ${def.label} range`}>
          <Pencil aria-hidden />
          Edit
        </Button>
      </div>
      <dl className="grid gap-1 text-sm">
        {cells.map(({ sex, label, clinicRow, defaultRow }) => {
          const range = clinicRow ?? defaultRow
          return (
            <div key={sex} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <dt className="w-24 shrink-0 text-muted-foreground">{label}</dt>
              <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <span>{range ? rangeText(def, range) : 'Not set: shown as unrated'}</span>
                {clinicRow ? (
                  <Badge>Clinic</Badge>
                ) : defaultRow ? (
                  <Badge variant="secondary">Default</Badge>
                ) : null}
                {!clinicRow && defaultRow && !defaultRow.validated && (
                  <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-900">
                    Placeholder
                  </Badge>
                )}
                {clinicRow?.note && (
                  <span className="text-xs text-muted-foreground">{clinicRow.note}</span>
                )}
                {!clinicRow && defaultRow && (
                  <span className="basis-full text-xs text-muted-foreground">
                    {defaultRow.sourceNote}{' '}
                    <a
                      className="underline"
                      href={defaultRow.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      View source
                    </a>
                  </span>
                )}
              </dd>
            </div>
          )
        })}
      </dl>
      {evidence && (
        <p className="text-xs text-muted-foreground">
          {evidence.note}{' '}
          <a className="underline" href={evidence.url} target="_blank" rel="noopener noreferrer">
            View study or guidance
          </a>
        </p>
      )}
    </li>
  )
}

function ProtocolRanges({
  protocol,
  clinic,
  onEdit,
}: {
  protocol: Protocol
  clinic: readonly StoredReferenceRange[]
  onEdit: (def: MeasurementDefinition) => void
}) {
  const measurements = measurementsFor(protocol)
  return (
    <div className="grid gap-6">
      {REGIONS.map((region) => {
        const inRegion = measurements.filter((m) => m.region === region.id)
        if (inRegion.length === 0) return null
        return (
          <section key={region.id} aria-labelledby={`${protocol}-${region.id}`}>
            <h3 id={`${protocol}-${region.id}`} className="border-b pb-1 text-sm font-semibold">
              {region.label}
            </h3>
            <ul className="divide-y">
              {inRegion.map((def) => (
                <MeasurementRanges
                  key={def.id}
                  def={def}
                  clinic={clinic}
                  onEdit={() => onEdit(def)}
                />
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

/** /settings/ranges (docs/SPEC.md §5.7, §8.5). */
export function ReferenceRangesPage() {
  const clinic = useReferenceRanges()
  const [editing, setEditing] = useState<MeasurementDefinition | null>(null)
  if (clinic === undefined) return <PageLoading />
  return (
    <div className="grid max-w-3xl gap-4">
      <Alert>
        <Info aria-hidden />
        <AlertDescription>
          Default reference values come from published literature and guidelines. Review them with
          your clinical lead before use.
        </AlertDescription>
      </Alert>
      <p className="text-sm text-muted-foreground">
        Defaults are adult screening criteria and workstation targets. A result outside a range does
        not establish a diagnosis. Measurements without a matching cutoff stay unrated until you set
        a range. Changes apply to drafts. Finalized assessments keep their original ratings.
      </p>
      <Tabs defaultValue="standing">
        <TabsList>
          {POSTURES.map((protocol) => (
            <TabsTrigger key={protocol} value={protocol}>
              {PROTOCOL_LABELS[protocol]}
            </TabsTrigger>
          ))}
        </TabsList>
        {POSTURES.map((protocol) => (
          <TabsContent key={protocol} value={protocol} className="pt-4">
            <ProtocolRanges protocol={protocol} clinic={clinic} onEdit={setEditing} />
          </TabsContent>
        ))}
      </Tabs>
      <RangeDialog def={editing} clinic={clinic} onClose={() => setEditing(null)} />
    </div>
  )
}
