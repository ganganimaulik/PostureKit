import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { userMessage, type ClinicDetails, type Settings } from '@/data'
import {
  clinicFormValues,
  clinicSchema,
  type ClinicFormOutput,
  type ClinicFormValues,
} from './clinic-schema'
import { LogoField } from './LogoField'

interface ClinicFormProps {
  settings: Settings | null
  submitLabel: string
  onSubmit: (details: ClinicDetails) => Promise<void>
  /** First-run setup leaves out the report footer. */
  showReportFooter?: boolean
  /** Extra buttons next to the submit button (e.g. "Skip for now"). */
  secondaryActions?: ReactNode
}

export function ClinicForm({
  settings,
  submitLabel,
  onSubmit,
  showReportFooter = true,
  secondaryActions,
}: ClinicFormProps) {
  const id = useId()
  const [logo, setLogo] = useState<Blob | null>(settings?.logo ?? null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ClinicFormValues, unknown, ClinicFormOutput>({
    resolver: zodResolver(clinicSchema),
    defaultValues: clinicFormValues(settings),
  })

  const submit = handleSubmit(async (values) => {
    try {
      // An explicit undefined removes a previously saved logo.
      await onSubmit({ ...values, logo: logo ?? undefined })
    } catch (error) {
      toast.error(userMessage(error))
    }
  })

  const text = (
    name: keyof ClinicFormValues,
    label: string,
    props: React.ComponentProps<typeof Input> = {},
  ) => (
    <Field data-invalid={!!errors[name]}>
      <FieldLabel htmlFor={`${id}-${name}`}>{label}</FieldLabel>
      <Input
        id={`${id}-${name}`}
        aria-invalid={errors[name] ? true : undefined}
        {...props}
        {...register(name)}
      />
      <FieldError errors={[errors[name]]} />
    </Field>
  )

  return (
    <form onSubmit={submit} noValidate className="max-w-2xl">
      <FieldGroup>
        {text('clinicName', 'Clinic name', { autoComplete: 'organization' })}
        <LogoField value={logo} onChange={setLogo} />
        <Field data-invalid={!!errors.address}>
          <FieldLabel htmlFor={`${id}-address`}>Address</FieldLabel>
          <Textarea id={`${id}-address`} rows={2} {...register('address')} />
          <FieldError errors={[errors.address]} />
        </Field>
        <div className="grid gap-6 sm:grid-cols-2">
          {text('phone', 'Phone', { type: 'tel' })}
          {text('email', 'Email', { type: 'email' })}
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          {text('website', 'Website', { inputMode: 'url' })}
          {text('defaultClinicianName', 'Default clinician name')}
        </div>
        {showReportFooter && (
          <Field data-invalid={!!errors.reportFooter}>
            <FieldLabel htmlFor={`${id}-reportFooter`}>Report footer</FieldLabel>
            <Textarea id={`${id}-reportFooter`} rows={2} {...register('reportFooter')} />
            <FieldError errors={[errors.reportFooter]} />
          </Field>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting && <Spinner />}
            {submitLabel}
          </Button>
          {secondaryActions}
        </div>
      </FieldGroup>
    </form>
  )
}
