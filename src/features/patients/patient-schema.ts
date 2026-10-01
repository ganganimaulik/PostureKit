import { z } from 'zod'
import type { Sex } from '@/core'
import { normalizePatientCode, type Patient, type PatientInput } from '@/data'
import { todayIsoDate } from '@/lib/format'

export const SEX_OPTIONS: readonly { value: Sex; label: string }[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'other', label: 'Other' },
  { value: 'unspecified', label: 'Not specified' },
]

export const HEIGHT_RANGE_CM = { min: 50, max: 250 } as const

/** YYYY-MM-DD for a real date between 1900 and today. */
function isPastDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(year, month - 1, day)
  const real =
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
  return real && year >= 1900 && value <= todayIsoDate()
}

const isHeight = (value: string): boolean => {
  const n = Number(value)
  return Number.isFinite(n) && n >= HEIGHT_RANGE_CM.min && n <= HEIGHT_RANGE_CM.max
}

/** Blank optional text is stored as absent. */
const optional = (text: z.ZodString) => text.transform((v) => (v === '' ? undefined : v))

/**
 * Patient form (docs/SPEC.md §5.4). Only the name is required; the code is generated but
 * editable. Inputs are strings; the output is a PatientInput.
 */
export const patientSchema = z.object({
  patientCode: z
    .string()
    .trim()
    .min(1, 'Enter a patient code.')
    .max(32, 'Use 32 characters or fewer.')
    .transform(normalizePatientCode),
  fullName: z
    .string()
    .trim()
    .min(1, "Enter the patient's name.")
    .max(100, 'Use 100 characters or fewer.'),
  sex: z.enum(['male', 'female', 'other', 'unspecified']),
  dob: optional(
    z
      .string()
      .trim()
      .refine((v) => v === '' || isPastDate(v), 'Enter a date of birth in the past.'),
  ),
  heightCm: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || isHeight(v),
      `Enter a height between ${HEIGHT_RANGE_CM.min} and ${HEIGHT_RANGE_CM.max} cm.`,
    )
    .transform((v) => (v === '' ? undefined : Math.round(Number(v) * 10) / 10)),
  phone: optional(
    z
      .string()
      .trim()
      .max(30, 'Use 30 characters or fewer.')
      .refine(
        (v) => v === '' || /^\+?[\d\s()-]+$/.test(v),
        'Use digits, spaces, +, - and brackets.',
      ),
  ),
  email: optional(
    z
      .string()
      .trim()
      .refine((v) => v === '' || z.email().safeParse(v).success, 'Enter a valid email address.'),
  ),
  notes: optional(z.string().trim().max(2000, 'Use 2000 characters or fewer.')),
}) satisfies z.ZodType<PatientInput, unknown>

export type PatientFormValues = z.input<typeof patientSchema>

export function patientFormValues(patient: Patient | null, code: string): PatientFormValues {
  return {
    patientCode: patient?.patientCode ?? code,
    fullName: patient?.fullName ?? '',
    sex: patient?.sex ?? 'unspecified',
    dob: patient?.dob ?? '',
    heightCm: patient?.heightCm !== undefined ? String(patient.heightCm) : '',
    phone: patient?.phone ?? '',
    email: patient?.email ?? '',
    notes: patient?.notes ?? '',
  }
}
