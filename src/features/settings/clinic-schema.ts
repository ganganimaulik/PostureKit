import { z } from 'zod'
import type { ClinicDetails, Settings } from '@/data'

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max} characters or fewer.`)
    .transform((v) => (v === '' ? undefined : v))

/** Clinic details for report headers (docs/SPEC.md §5.1, §5.7). Everything is optional. */
export const clinicSchema = z.object({
  clinicName: optionalText(100),
  address: optionalText(300),
  phone: optionalText(40),
  email: z
    .string()
    .trim()
    .refine((v) => v === '' || z.email().safeParse(v).success, 'Enter a valid email address.')
    .transform((v) => (v === '' ? undefined : v)),
  website: optionalText(100),
  defaultClinicianName: optionalText(100),
  reportFooter: optionalText(300),
})

export type ClinicFormValues = z.input<typeof clinicSchema>
export type ClinicFormOutput = Omit<ClinicDetails, 'logo'>

export const clinicFormValues = (settings: Settings | null | undefined): ClinicFormValues => ({
  clinicName: settings?.clinicName ?? '',
  address: settings?.address ?? '',
  phone: settings?.phone ?? '',
  email: settings?.email ?? '',
  website: settings?.website ?? '',
  defaultClinicianName: settings?.defaultClinicianName ?? '',
  reportFooter: settings?.reportFooter ?? '',
})
