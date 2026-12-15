// What a report shows (docs/SPEC.md §10), worked out from a finalized assessment's stored
// results so the PDF matches the review step. Pure: images arrive as data URLs.

import {
  bilateralPairs,
  directionOf,
  formatMagnitude,
  formatRange,
  formatValue,
  getView,
  measurementById,
  protocolLabel,
  selectedViews,
  type Focus,
  withUnit,
  type Protocol,
  type Status,
  type ViewId,
} from '@/core'
import type { Assessment, AssessmentView, ClinicDetails, Patient } from '@/data'
import { measurementLabel, resultName } from '@/features/review/result-text'
import { snapshotRows, type ResultRow } from '@/features/review/results'
import { ageInYears, formatDate, sexLabel } from '@/lib/format'

export const STATUS_LABEL: Readonly<Record<Status, string>> = {
  normal: 'In range',
  borderline: 'Borderline',
  abnormal: 'Out of range',
  unrated: 'Unrated',
}

export interface ReportClinic {
  /** Unset until the clinic is set up. */
  name?: string
  /** data URL */
  logo?: string
  address?: string
  contact: string[]
  footer?: string
}

export interface ReportPatient {
  name: string
  code: string
  age?: string
  sex: string
  height?: string
  date: string
  clinician?: string
  complaint?: string
}

export interface ReportRow {
  key: string
  name: string
  value: string
  direction: string
  reference: string
  status: Status
}

export interface ReportView {
  id: ViewId
  label: string
  /** The annotated photo as a JPEG data URL. */
  image?: string
  rows: ReportRow[]
}

export interface ReportModel {
  title: string
  clinic: ReportClinic
  patient: ReportPatient
  summary: string[]
  views: ReportView[]
  /** Views without a photo, or excluded, with why. */
  notAssessed: string[]
  rightLeft: { name: string; right: string; left: string; difference: string }[]
  /** Plumb-line deviations, when the views were calibrated. */
  plumb: (ReportRow & { view: string })[]
  notes: string
  appendix: { name: string; definition: string }[]
  algorithmVersion: string
}

export interface ReportInputs {
  assessment: Assessment
  patient: Patient | null
  clinic: ClinicDetails | null
  views: readonly AssessmentView[]
  /** Annotated images by view, as data URLs. */
  images: Partial<Record<ViewId, string>>
  /** The clinic logo as a data URL. */
  logo?: string
}

const isPlumb = (row: ResultRow) => row.measurementId.startsWith('plumb_')

/** A signed difference: "+2.0°", "−1.5 cm", "0.0°". */
export function signed(value: number, unit: 'deg' | 'cm'): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return withUnit(`${sign}${Math.abs(value).toFixed(1)}`, unit)
}

export function reportRow(row: ResultRow, withSide = true): ReportRow {
  const def = measurementById(row.measurementId)
  const secondary = row.secondary
    ? ` (${withUnit(Math.abs(row.secondary.value).toFixed(1), row.secondary.unit)})`
    : ''
  return {
    key: row.key,
    name: resultName(row, withSide),
    value: row.value === null ? 'Not measured' : `${formatMagnitude(def, row.value)}${secondary}`,
    direction: row.value === null ? '' : (directionOf(def, row.value) ?? ''),
    reference: formatRange(def, row.range) ?? '—',
    status: row.status,
  }
}

export function clinicFor(clinic: ClinicDetails | null, logo?: string): ReportClinic {
  return {
    ...(clinic?.clinicName?.trim() ? { name: clinic.clinicName.trim() } : {}),
    ...(logo ? { logo } : {}),
    ...(clinic?.address?.trim() ? { address: clinic.address.trim() } : {}),
    contact: [clinic?.phone, clinic?.email, clinic?.website].flatMap((v) =>
      v?.trim() ? [v.trim()] : [],
    ),
    ...(clinic?.reportFooter?.trim() ? { footer: clinic.reportFooter.trim() } : {}),
  }
}

export function patientFor(patient: Patient | null, assessment: Assessment): ReportPatient {
  return {
    name: patient?.fullName ?? 'Unknown patient',
    code: patient?.patientCode ?? '—',
    ...(patient?.dob
      ? { age: `${ageInYears(patient.dob, new Date(assessment.assessedAt))} years` }
      : {}),
    sex: patient ? sexLabel(patient.sex) : '—',
    ...(patient?.heightCm !== undefined ? { height: `${patient.heightCm} cm` } : {}),
    date: formatDate(assessment.assessedAt),
    ...(assessment.clinicianName?.trim() ? { clinician: assessment.clinicianName.trim() } : {}),
    ...(assessment.complaint?.trim() ? { complaint: assessment.complaint.trim() } : {}),
  }
}

/** Views that weren't measured, e.g. "Back: excluded (patient can't stand unaided)". */
export function notAssessed(
  protocol: Protocol,
  views: readonly AssessmentView[],
  focus?: Focus,
): string[] {
  const byView = new Map(views.map((v) => [v.view, v]))
  return selectedViews({ protocol, focus }).flatMap((def) => {
    const view = byView.get(def.id)
    if (view?.excludedReason) return [`${def.label}: excluded (${view.excludedReason})`]
    if (!view?.imageId) return def.optional ? [] : [`${def.label}: no photo`]
    return []
  })
}

export function buildReport(inputs: ReportInputs): ReportModel {
  const { assessment, views, images } = inputs
  if (assessment.status !== 'finalized' || !assessment.results) {
    throw new Error('Reports are made from finalized assessments.')
  }
  const rows = snapshotRows(assessment.protocol, assessment.results)
  const measured = new Set(views.filter((v) => v.imageId && !v.excludedReason).map((v) => v.view))

  const reportViews: ReportView[] = selectedViews(assessment)
    .filter((def) => measured.has(def.id))
    .map((def) => ({
      id: def.id,
      label: def.label,
      ...(images[def.id] ? { image: images[def.id] } : {}),
      // A side view holds one side only, so its rows go without the side word.
      rows: rows
        .filter((r) => r.view === def.id && !isPlumb(r))
        .map((r) => reportRow(r, def.kind !== 'side')),
    }))

  const rightLeft = bilateralPairs(rows)
    .filter((p) => p.right.value !== null || p.left.value !== null)
    .map((p) => {
      const def = measurementById(p.measurementId)
      const text = (value: number | null) => (value === null ? '—' : formatValue(def, value))
      return {
        name: measurementLabel(def, assessment.protocol),
        right: text(p.right.value),
        left: text(p.left.value),
        difference: p.difference === null ? '—' : signed(p.difference, def.unit),
      }
    })

  const plumb = rows
    .filter((r) => isPlumb(r) && r.value !== null)
    .map((r) => ({ ...reportRow(r), view: getView(r.view, assessment.protocol).label }))

  const included = new Set([...reportViews.flatMap((v) => v.rows), ...plumb].map((r) => r.key))
  const appendix = [
    ...new Set(rows.filter((r) => included.has(r.key)).map((r) => r.measurementId)),
  ].map((id) => {
    const def = measurementById(id)
    return { name: measurementLabel(def, assessment.protocol), definition: def.definition }
  })

  return {
    title: `${protocolLabel(assessment)} posture assessment`,
    clinic: clinicFor(inputs.clinic, inputs.logo),
    patient: patientFor(inputs.patient, assessment),
    summary: (assessment.observations ?? '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean),
    views: reportViews,
    notAssessed: notAssessed(assessment.protocol, views, assessment.focus),
    rightLeft,
    plumb,
    notes: assessment.notes?.trim() ?? '',
    appendix,
    algorithmVersion: assessment.algorithmVersion ?? '',
  }
}
