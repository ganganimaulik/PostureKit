import { zodResolver } from '@hookform/resolvers/zod'
import { useId } from 'react'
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
import { DuplicatePatientCodeError, userMessage, type PatientInput } from '@/data'
import { todayIsoDate } from '@/lib/format'
import {
  HEIGHT_RANGE_CM,
  patientSchema,
  SEX_OPTIONS,
  type PatientFormValues,
} from './patient-schema'

interface PatientFormProps {
  defaultValues: PatientFormValues
  submitLabel: string
  onSubmit: (input: PatientInput) => Promise<void>
  onCancel: () => void
}

export function PatientForm({ defaultValues, submitLabel, onSubmit, onCancel }: PatientFormProps) {
  const id = useId()
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PatientFormValues, unknown, PatientInput>({
    resolver: zodResolver(patientSchema),
    defaultValues,
  })

  const submit = handleSubmit(async (input) => {
    try {
      await onSubmit(input)
    } catch (error) {
      if (error instanceof DuplicatePatientCodeError) {
        setError('patientCode', { message: error.message }, { shouldFocus: true })
      } else {
        toast.error(userMessage(error))
      }
    }
  })

  const field = (name: keyof PatientFormValues) => ({
    id: `${id}-${name}`,
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': `${id}-${name}-hint`,
  })

  return (
    <form onSubmit={submit} noValidate className="max-w-2xl">
      <FieldGroup>
        <div className="grid gap-6 sm:grid-cols-[2fr_1fr]">
          <Field data-invalid={!!errors.fullName}>
            <FieldLabel htmlFor={`${id}-fullName`}>Full name</FieldLabel>
            <Input {...field('fullName')} {...register('fullName')} autoComplete="off" />
            <FieldError id={`${id}-fullName-hint`} errors={[errors.fullName]} />
          </Field>
          <Field data-invalid={!!errors.patientCode}>
            <FieldLabel htmlFor={`${id}-patientCode`}>Patient code</FieldLabel>
            <Input
              {...field('patientCode')}
              {...register('patientCode')}
              autoComplete="off"
              spellCheck={false}
              className="uppercase"
            />
            {errors.patientCode ? (
              <FieldError id={`${id}-patientCode-hint`} errors={[errors.patientCode]} />
            ) : (
              <FieldDescription id={`${id}-patientCode-hint`}>
                Generated for you. You can change it.
              </FieldDescription>
            )}
          </Field>
        </div>

        <FieldSet>
          <FieldLegend variant="label">Sex</FieldLegend>
          <FieldDescription>
            Used to pick sex-specific reference ranges, e.g. the Q angle.
          </FieldDescription>
          <Controller
            control={control}
            name="sex"
            render={({ field: { value, onChange } }) => (
              <RadioGroup
                value={value}
                onValueChange={(next) => onChange(next)}
                className="flex flex-wrap gap-x-6 gap-y-3"
              >
                {SEX_OPTIONS.map((option) => (
                  <Field key={option.value} orientation="horizontal" className="w-auto">
                    <RadioGroupItem value={option.value} id={`${id}-sex-${option.value}`} />
                    <FieldLabel htmlFor={`${id}-sex-${option.value}`} className="font-normal">
                      {option.label}
                    </FieldLabel>
                  </Field>
                ))}
              </RadioGroup>
            )}
          />
        </FieldSet>

        <div className="grid gap-6 sm:grid-cols-2">
          <Field data-invalid={!!errors.dob}>
            <FieldLabel htmlFor={`${id}-dob`}>Date of birth</FieldLabel>
            <Input type="date" max={todayIsoDate()} {...field('dob')} {...register('dob')} />
            <FieldError id={`${id}-dob-hint`} errors={[errors.dob]} />
          </Field>
          <Field data-invalid={!!errors.heightCm}>
            <FieldLabel htmlFor={`${id}-heightCm`}>Height (cm)</FieldLabel>
            <Input
              type="number"
              inputMode="decimal"
              step="0.1"
              min={HEIGHT_RANGE_CM.min}
              max={HEIGHT_RANGE_CM.max}
              {...field('heightCm')}
              {...register('heightCm')}
            />
            {errors.heightCm ? (
              <FieldError id={`${id}-heightCm-hint`} errors={[errors.heightCm]} />
            ) : (
              <FieldDescription id={`${id}-heightCm-hint`}>
                Lets you set the photo scale from the patient&apos;s height.
              </FieldDescription>
            )}
          </Field>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <Field data-invalid={!!errors.phone}>
            <FieldLabel htmlFor={`${id}-phone`}>Phone</FieldLabel>
            <Input type="tel" autoComplete="off" {...field('phone')} {...register('phone')} />
            <FieldError id={`${id}-phone-hint`} errors={[errors.phone]} />
          </Field>
          <Field data-invalid={!!errors.email}>
            <FieldLabel htmlFor={`${id}-email`}>Email</FieldLabel>
            <Input type="email" autoComplete="off" {...field('email')} {...register('email')} />
            <FieldError id={`${id}-email-hint`} errors={[errors.email]} />
          </Field>
        </div>

        <Field data-invalid={!!errors.notes}>
          <FieldLabel htmlFor={`${id}-notes`}>Notes</FieldLabel>
          <Textarea rows={3} {...field('notes')} {...register('notes')} />
          <FieldError id={`${id}-notes-hint`} errors={[errors.notes]} />
        </Field>

        <div className="flex gap-2">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting && <Spinner />}
            {submitLabel}
          </Button>
          <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
        </div>
      </FieldGroup>
    </form>
  )
}
