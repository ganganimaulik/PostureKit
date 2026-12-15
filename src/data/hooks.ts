// Live queries for components. Features use these instead of dexie-react-hooks, so a different
// backend can replace Dexie later without touching them. `undefined` means still loading.

import { useLiveQuery } from 'dexie-react-hooks'
import { assessmentsRepo, imagesRepo, viewsRepo } from './assessments'
import { movementsRepo } from './movements'
import { patientsRepo } from './patients'
import { referenceRangesRepo } from './reference-ranges'
import { reportsRepo, type ReportsSummary } from './reports'
import { settingsRepo } from './settings'
import type {
  Assessment,
  AssessmentView,
  Patient,
  Report,
  Settings,
  StoredReferenceRange,
} from './types'

/**
 * useLiveQuery keeps returning the previous result while it re-runs for new arguments. This
 * reports loading instead, until the result for these arguments arrives, so a page never shows
 * (or acts on) another record's data: on first load, an id that was undefined is still "not
 * found" for a moment after it arrives.
 */
function useQueryFor<T>(args: readonly unknown[], querier: () => Promise<T>): T | undefined {
  const key = JSON.stringify(args)
  const result = useLiveQuery(async () => ({ key, value: await querier() }), [key])
  return result?.key === key ? result.value : undefined
}

/** null until first-run setup has created the settings row. */
export const useSettings = (): Settings | null | undefined =>
  useLiveQuery(async () => (await settingsRepo.get()) ?? null, [])

/** The code a new patient gets unless the clinician changes it. */
export const useNextPatientCode = (): string | undefined =>
  useLiveQuery(() => patientsRepo.nextPatientCode(), [])

export const usePatients = (search = ''): Patient[] | undefined =>
  useLiveQuery(() => patientsRepo.list(search), [search])

/** null when there is no such patient. */
export const usePatient = (id: string | undefined): Patient | null | undefined =>
  useQueryFor([id], async () => (id ? ((await patientsRepo.get(id)) ?? null) : null))

export const usePatientAssessments = (patientId: string | undefined): Assessment[] | undefined =>
  useQueryFor([patientId], async () => (patientId ? assessmentsRepo.listForPatient(patientId) : []))

/** null when there is no such assessment. */
export const useAssessment = (id: string | undefined): Assessment | null | undefined =>
  useQueryFor([id], async () => (id ? ((await assessmentsRepo.get(id)) ?? null) : null))

export const useAssessmentViews = (
  assessmentId: string | undefined,
): AssessmentView[] | undefined =>
  useQueryFor([assessmentId], async () =>
    assessmentId ? viewsRepo.listForAssessment(assessmentId) : [],
  )

/** The stored photo; null when there is none. */
export const useImage = (id: string | undefined): Blob | null | undefined =>
  useQueryFor([id], async () => (id ? ((await imagesRepo.get(id))?.blob ?? null) : null))

/** The clinic's reference-range overrides (empty until the clinic edits any). */
export const useReferenceRanges = (): StoredReferenceRange[] | undefined =>
  useLiveQuery(() => referenceRangesRepo.list(), [])

/** An assessment with its patient (null if deleted) and views, for lists. */
export interface AssessmentSummary {
  assessment: Assessment
  patient: Patient | null
  views: AssessmentView[]
}

async function summarize(assessments: Assessment[]): Promise<AssessmentSummary[]> {
  const [patients, views] = await Promise.all([
    Promise.all(assessments.map((a) => patientsRepo.get(a.patientId))),
    viewsRepo.listForAssessments(assessments.map((a) => a.id)),
  ])
  return assessments.map((assessment, index) => ({
    assessment,
    patient: patients[index] ?? null,
    views: views.filter((v) => v.assessmentId === assessment.id),
  }))
}

/** Drafts to finish, most recently changed first (dashboard). */
export const useDraftSummaries = (): AssessmentSummary[] | undefined =>
  useLiveQuery(async () => summarize(await assessmentsRepo.listDrafts()), [])

/** The most recently finalized assessments (dashboard). */
export const useRecentFinalized = (limit: number): AssessmentSummary[] | undefined =>
  useLiveQuery(async () => summarize(await assessmentsRepo.listFinalized(limit)), [limit])

export const useReportsSummary = (): ReportsSummary | undefined =>
  useLiveQuery(() => reportsRepo.summary(), [])

/** The stored PDF for an assessment (or a comparison); null when there is none yet. */
export const useLatestReport = (
  assessmentId: string | undefined,
  compareAssessmentId?: string,
): Report | null | undefined =>
  useQueryFor([assessmentId, compareAssessmentId], async () =>
    assessmentId ? ((await reportsRepo.latest(assessmentId, compareAssessmentId)) ?? null) : null,
  )

export const useMovements = (patientId: string) =>
  useQueryFor([patientId], () => movementsRepo.list(patientId))
