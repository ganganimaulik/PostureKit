// Live queries for components. Features use these instead of dexie-react-hooks, so a different
// backend can replace Dexie later without touching them. `undefined` means still loading.

import { useLiveQuery } from 'dexie-react-hooks'
import { assessmentsRepo, imagesRepo, viewsRepo } from './assessments'
import { patientsRepo } from './patients'
import { referenceRangesRepo } from './reference-ranges'
import { settingsRepo } from './settings'
import type { Assessment, AssessmentView, Patient, Settings, StoredReferenceRange } from './types'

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
  useLiveQuery(async () => (id ? ((await patientsRepo.get(id)) ?? null) : null), [id])

export const usePatientAssessments = (patientId: string | undefined): Assessment[] | undefined =>
  useLiveQuery(
    async () => (patientId ? assessmentsRepo.listForPatient(patientId) : []),
    [patientId],
  )

/** null when there is no such assessment. */
export const useAssessment = (id: string | undefined): Assessment | null | undefined =>
  useLiveQuery(async () => (id ? ((await assessmentsRepo.get(id)) ?? null) : null), [id])

export const useAssessmentViews = (
  assessmentId: string | undefined,
): AssessmentView[] | undefined =>
  useLiveQuery(
    async () => (assessmentId ? viewsRepo.listForAssessment(assessmentId) : []),
    [assessmentId],
  )

/** The stored photo; null when there is none. */
export const useImage = (id: string | undefined): Blob | null | undefined =>
  useLiveQuery(async () => (id ? ((await imagesRepo.get(id))?.blob ?? null) : null), [id])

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
