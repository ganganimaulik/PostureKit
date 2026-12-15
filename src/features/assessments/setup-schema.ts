import { PROTOCOL_IDS } from '@/core'
import { z } from 'zod'
import type { NewAssessment } from '@/data'
import { todayIsoDate } from '@/lib/format'

/** YYYY-MM-DD for a real date from 2000 to today. */
export function isAssessmentDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(year, month - 1, day)
  const real =
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
  return real && year >= 2000 && value <= todayIsoDate()
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max} characters or fewer.`)
    .transform((v) => (v === '' ? undefined : v))

/** Wizard step 1 (docs/SPEC.md §5.5): patient, protocol, date, clinician, complaint. */
export const setupSchema = z.object({
  patientId: z.string().min(1, 'Choose a patient.'),
  protocol: z.enum(PROTOCOL_IDS),
  assessedAt: z.string().refine(isAssessmentDate, 'Enter a date that is not in the future.'),
  clinicianName: optionalText(100),
  complaint: optionalText(1000),
}) satisfies z.ZodType<NewAssessment, unknown>

export type SetupValues = z.input<typeof setupSchema>
