import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { focusSummary } from './focus-summary'
import { FocusEditor } from './FocusEditor'
import { PROTOCOLS, focusedProtocols, selectedViews, type Focus } from '@/core'
import { useSettings, userMessage, type NewAssessment } from '@/data'
import { todayIsoDate } from '@/lib/format'
import { PatientPicker } from './PatientPicker'
import { setupSchema, type SetupValues } from './setup-schema'

const PROTOCOL_OPTIONS = [
  {
    value: 'combined',
    label: 'Combined',
    description:
      'Standing, squat and sitting in one report. Capture 9 views live or upload the photos together. Heel close-up optional.',
  },
  {
    value: 'standing',
    label: 'Standing',
    description: `${PROTOCOLS.standing.views.length - 1} photos (front, back, both sides) plus an optional heel close-up.`,
  },
  { value: 'squat', label: 'Squat', description: 'Front and both sides at the same squat depth.' },
  { value: 'sitting', label: 'Sitting', description: 'Both sides at the workstation.' },
] as const

interface SetupFormProps {
  defaultValues: SetupValues & { focus?: Focus }
  /** The protocol can't change once photos have been added. */
  protocolLocked: boolean
  submitLabel: string
  onSubmit: (values: NewAssessment) => Promise<void>
  /** A finalized assessment: shown, not editable. */
  readOnly?: boolean
}

export function SetupForm({
  defaultValues,
  protocolLocked,
  submitLabel,
  onSubmit,
  readOnly = false,
}: SetupFormProps) {
  const id = useId()
  const templates = useSettings()?.templates ?? []
  const [focus, setFocus] = useState(defaultValues.focus)
  const [editing, setEditing] = useState(false)
  const options = [...focusedProtocols, ...templates]
  if (focus && !options.some((t) => t.name === focus.name && t.keys.join() === focus.keys.join()))
    options.push(focus)
  const selected = options.findIndex(
    (t) => t.name === focus?.name && t.keys.join() === focus.keys.join(),
  )

  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SetupValues, unknown, NewAssessment>({
    resolver: zodResolver(setupSchema),
    defaultValues,
  })

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit({ ...values, protocol: focus ? 'combined' : values.protocol, focus })
    } catch (error) {
      toast.error(userMessage(error))
    }
  })

  return (
    <form onSubmit={submit} noValidate className="max-w-2xl">
      {/* A disabled fieldset turns every control inside read-only at once. */}
      <fieldset disabled={readOnly} className="m-0 min-w-0 border-0 p-0">
        <FieldGroup>
          <FieldSet>
            <FieldLegend variant="label">Patient</FieldLegend>
            <Controller
              control={control}
              name="patientId"
              render={({ field }) => (
                <PatientPicker
                  value={field.value}
                  onChange={field.onChange}
                  invalid={!!errors.patientId}
                  errorId={`${id}-patient-error`}
                />
              )}
            />
            <FieldError id={`${id}-patient-error`} errors={[errors.patientId]} />
          </FieldSet>

          <FieldSet>
            <FieldLegend variant="label">Protocol</FieldLegend>
            {protocolLocked && (
              <FieldDescription>
                The protocol is fixed once photos have been added.
              </FieldDescription>
            )}
            <Controller
              control={control}
              name="protocol"
              render={({ field }) => (
                <RadioGroup
                  value={focus ? 'focus-' + selected : field.value}
                  onValueChange={(next) => {
                    if (next.startsWith('focus-')) setFocus(options[Number(next.slice(6))])
                    else {
                      setFocus(undefined)
                      field.onChange(next)
                    }
                  }}
                  disabled={protocolLocked}
                  className="grid gap-3 sm:grid-cols-2"
                >
                  {PROTOCOL_OPTIONS.map((option) => (
                    <Field
                      key={option.value}
                      orientation="horizontal"
                      className="items-start rounded-lg border p-3"
                    >
                      <RadioGroupItem value={option.value} id={`${id}-${option.value}`} />
                      <div className="grid gap-1">
                        <FieldLabel htmlFor={`${id}-${option.value}`}>{option.label}</FieldLabel>
                        <FieldDescription>{option.description}</FieldDescription>
                      </div>
                    </Field>
                  ))}
                  <div className="col-span-full mt-1 text-sm font-medium">Focused protocols</div>
                  {options.map((option, i) => (
                    <Field
                      key={i}
                      orientation="horizontal"
                      className="min-w-0 items-start rounded-lg border p-3 has-aria-checked:border-primary has-aria-checked:bg-primary/5"
                    >
                      <RadioGroupItem value={'focus-' + i} id={id + '-focus-' + i} />
                      <div className="grid min-w-0 gap-1">
                        <FieldLabel className="wrap-anywhere" htmlFor={id + '-focus-' + i}>
                          {option.name}
                        </FieldLabel>
                        <FieldDescription>
                          {i >= focusedProtocols.length &&
                          i < focusedProtocols.length + templates.length
                            ? 'Clinic · '
                            : ''}
                          {focusSummary(option.keys)}
                        </FieldDescription>
                      </div>
                    </Field>
                  ))}
                </RadioGroup>
              )}
            />
            {focus && (
              <FieldDescription>
                {selectedViews({ protocol: 'combined', focus })
                  .map((d) => d.label)
                  .join(', ')}
              </FieldDescription>
            )}
            {!protocolLocked && !readOnly && (
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => setEditing(true)}>
                  {focus ? 'Customize selection' : 'Create custom protocol'}
                </Button>
              </div>
            )}
            {editing && (
              <FocusEditor
                initial={focus}
                templates={templates}
                onApply={setFocus}
                onDelete={() => setFocus(undefined)}
                onClose={() => setEditing(false)}
              />
            )}
          </FieldSet>

          <div className="grid gap-6 sm:grid-cols-2">
            <Field data-invalid={!!errors.assessedAt}>
              <FieldLabel htmlFor={`${id}-date`}>Date</FieldLabel>
              <Input
                id={`${id}-date`}
                type="date"
                max={todayIsoDate()}
                aria-invalid={errors.assessedAt ? true : undefined}
                {...register('assessedAt')}
              />
              <FieldError errors={[errors.assessedAt]} />
            </Field>
            <Field data-invalid={!!errors.clinicianName}>
              <FieldLabel htmlFor={`${id}-clinician`}>Clinician</FieldLabel>
              <Input id={`${id}-clinician`} {...register('clinicianName')} />
              <FieldError errors={[errors.clinicianName]} />
            </Field>
          </div>

          <Field data-invalid={!!errors.complaint}>
            <FieldLabel htmlFor={`${id}-complaint`}>Presenting complaint</FieldLabel>
            <Textarea id={`${id}-complaint`} rows={3} {...register('complaint')} />
            <FieldError errors={[errors.complaint]} />
          </Field>

          {!readOnly && (
            <div>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Spinner />}
                {submitLabel}
              </Button>
            </div>
          )}
        </FieldGroup>
      </fieldset>
    </form>
  )
}
