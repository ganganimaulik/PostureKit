import { selectedViews, reviewView, type Landmark, type ViewCalibration, type ViewId } from '@/core'
import { db } from './db'
import { FinalizedError, guardStorage } from './errors'
import { newId, nowIso } from './ids'
import type {
  Assessment,
  AssessmentView,
  ResultSnapshot,
  StoredCaptureWarning,
  StoredImage,
} from './types'

export type NewAssessment = Pick<
  Assessment,
  'patientId' | 'focus' | 'protocol' | 'assessedAt' | 'clinicianName' | 'complaint'
>

const touch = (id: string) => db.assessments.update(id, { updatedAt: nowIso() })

/** Inside a write transaction: the assessment, which must still be a draft. */
async function draftOrThrow(id: string): Promise<Assessment> {
  const assessment = await db.assessments.get(id)
  if (!assessment) throw new Error(`Assessment ${id} not found`)
  if (assessment.status !== 'draft') throw new FinalizedError()
  return assessment
}

const newestFirst = (key: 'updatedAt' | 'finalizedAt') => (a: Assessment, b: Assessment) =>
  (b[key] ?? '').localeCompare(a[key] ?? '')

/** What finalizing stores (docs/SPEC.md §5.5 step 4). */
export interface FinalizeInput {
  results: Record<string, ResultSnapshot>
  algorithmVersion: string
  observations: string
  notes?: string
}

export const assessmentsRepo = {
  get: (id: string): Promise<Assessment | undefined> => db.assessments.get(id),

  /** Newest first. */
  listForPatient: (patientId: string): Promise<Assessment[]> =>
    db.assessments.where('patientId').equals(patientId).reverse().sortBy('assessedAt'),

  countForPatient: (patientId: string): Promise<number> =>
    db.assessments.where('patientId').equals(patientId).count(),

  /** Drafts of every patient, most recently changed first. */
  listDrafts: async (): Promise<Assessment[]> =>
    (await db.assessments.where('status').equals('draft').toArray()).sort(newestFirst('updatedAt')),

  /** Finalized assessments of every patient, most recently finalized first. */
  listFinalized: async (limit?: number): Promise<Assessment[]> => {
    const finalized = (await db.assessments.where('status').equals('finalized').toArray()).sort(
      newestFirst('finalizedAt'),
    )
    return limit === undefined ? finalized : finalized.slice(0, limit)
  },

  /** A new draft (docs/SPEC.md §5.5 step 1). */
  async create(input: NewAssessment): Promise<Assessment> {
    const now = nowIso()
    const assessment: Assessment = {
      ...input,
      id: newId(),
      status: 'draft',
      createdAt: now,
      updatedAt: now,
    }
    await guardStorage(() => db.assessments.add(assessment))
    return assessment
  },

  /** Setup changes. The protocol is fixed once any view has been captured or excluded. */
  async update(id: string, patch: Partial<NewAssessment>): Promise<Assessment> {
    return guardStorage(() =>
      db.transaction('rw', [db.assessments, db.views], async () => {
        const existing = await draftOrThrow(id)
        if (
          (patch.protocol && patch.protocol !== existing.protocol) ||
          ('focus' in patch && JSON.stringify(patch.focus) !== JSON.stringify(existing.focus))
        ) {
          if ((await db.views.where('assessmentId').equals(id).count()) > 0) {
            throw new Error("The protocol can't change after photos have been added.")
          }
        }
        const next: Assessment = { ...existing, ...patch, updatedAt: nowIso() }
        await db.assessments.put(next)
        return next
      }),
    )
  },

  /**
   * The review step's text while a draft: clinician notes, and observations once edited.
   * `observations: null` goes back to the generated observations.
   */
  async saveReview(
    id: string,
    patch: { observations?: string | null; notes?: string },
  ): Promise<Assessment> {
    return guardStorage(() =>
      db.transaction('rw', db.assessments, async () => {
        const existing = await draftOrThrow(id)
        const next: Assessment = { ...existing, updatedAt: nowIso() }
        if (patch.notes !== undefined) next.notes = patch.notes
        if (patch.observations === null) delete next.observations
        else if (patch.observations !== undefined) next.observations = patch.observations
        await db.assessments.put(next)
        return next
      }),
    )
  },

  /** Stores the results snapshot and makes the assessment read-only (docs/SPEC.md §5.5). */
  async finalize(id: string, input: FinalizeInput): Promise<Assessment> {
    return guardStorage(() =>
      db.transaction('rw', db.assessments, async () => {
        const existing = await draftOrThrow(id)
        const now = nowIso()
        const next: Assessment = {
          ...existing,
          ...input,
          status: 'finalized',
          finalizedAt: now,
          updatedAt: now,
        }
        await db.assessments.put(next)
        return next
      }),
    )
  },

  /**
   * Back to draft (after the clinician confirms). The stored results go until it is finalized
   * again, and so do its reports and the comparisons it is part of: they showed those results.
   */
  async reopen(id: string): Promise<Assessment> {
    return guardStorage(() =>
      db.transaction('rw', [db.assessments, db.reports], async () => {
        const existing = await db.assessments.get(id)
        if (!existing) throw new Error(`Assessment ${id} not found`)
        await db.reports
          .filter((r) => r.assessmentId === id || r.compareAssessmentId === id)
          .delete()
        const {
          results: _results,
          algorithmVersion: _version,
          finalizedAt: _at,
          ...rest
        } = existing
        const next: Assessment = { ...rest, status: 'draft', updatedAt: nowIso() }
        await db.assessments.put(next)
        return next
      }),
    )
  },

  /** Deletes the assessment with its views, images and reports. */
  async remove(id: string): Promise<void> {
    await db.transaction('rw', [db.assessments, db.views, db.images, db.reports], async () => {
      const views = await db.views.where('assessmentId').equals(id).toArray()
      await db.images.bulkDelete(views.flatMap((v) => (v.imageId ? [v.imageId] : [])))
      await db.views.bulkDelete(views.map((v) => v.id))
      await db.reports.where('assessmentId').equals(id).delete()
      await db.assessments.delete(id)
    })
  },
}

export interface CaptureInput {
  assessmentId: string
  view: ViewId
  image: Blob
  width: number
  height: number
  landmarks: Landmark[]
  calibration: ViewCalibration
  poseModel: string
  captureWarnings: StoredCaptureWarning[]
}

const viewSlot = (assessmentId: string, view: ViewId) =>
  db.views.where('[assessmentId+view]').equals([assessmentId, view]).first()

export const viewsRepo = {
  listForAssessment: (assessmentId: string): Promise<AssessmentView[]> =>
    db.views.where('assessmentId').equals(assessmentId).toArray(),

  listForAssessments: (assessmentIds: readonly string[]): Promise<AssessmentView[]> =>
    db.views.where('assessmentId').anyOf(assessmentIds).toArray(),

  get: (assessmentId: string, view: ViewId): Promise<AssessmentView | undefined> =>
    viewSlot(assessmentId, view),

  /**
   * Stores a captured or uploaded photo with its initial landmarks, in one transaction. A retake
   * replaces the view's image row and starts the landmarks again.
   */
  async saveCapture(input: CaptureInput): Promise<AssessmentView> {
    return guardStorage(() =>
      db.transaction('rw', [db.views, db.images, db.assessments], async () => {
        const assessment = await draftOrThrow(input.assessmentId)
        const definition = selectedViews(assessment).find((d) => d.id === input.view)
        if (!definition) throw new Error('View outside protocol')
        const landmarks = input.landmarks.filter((l) =>
          definition.landmarks.some((d) => d.id === l.id),
        )
        const existing = await viewSlot(input.assessmentId, input.view)
        const image: StoredImage = { id: newId(), blob: input.image, createdAt: nowIso() }
        await db.images.add(image)
        if (existing?.imageId) await db.images.delete(existing.imageId)
        const view: AssessmentView = {
          id: existing?.id ?? newId(),
          assessmentId: input.assessmentId,
          view: input.view,
          imageId: image.id,
          width: input.width,
          height: input.height,
          landmarks,
          calibration: input.calibration,
          poseModel: input.poseModel,
          captureWarnings: input.captureWarnings,
          completed: reviewView(input.view, landmarks, definition).complete,
        }
        await db.views.put(view)
        await touch(input.assessmentId)
        return view
      }),
    )
  },

  /**
   * Excludes a view with a reason (e.g. the patient can't stand unaided), or includes it again
   * with `null`. A photo already taken is kept.
   */
  async setExcluded(assessmentId: string, view: ViewId, reason: string | null): Promise<void> {
    await guardStorage(() =>
      db.transaction('rw', [db.views, db.assessments], async () => {
        await draftOrThrow(assessmentId)
        const existing = await viewSlot(assessmentId, view)
        const excludedReason = reason === null ? undefined : reason.trim() || 'Excluded'
        if (existing) {
          await db.views.put({ ...existing, excludedReason })
        } else if (excludedReason) {
          await db.views.add({
            id: newId(),
            assessmentId,
            view,
            landmarks: [],
            calibration: { rollCorrectionDeg: 0 },
            completed: false,
            excludedReason,
          })
        }
        await touch(assessmentId)
      }),
    )
  },

  /** New landmarks (re-run AI, and the editor in M4); `completed` follows the placement rule. */
  async updateLandmarks(
    id: string,
    landmarks: Landmark[],
    calibration?: ViewCalibration,
  ): Promise<void> {
    await guardStorage(() =>
      db.transaction('rw', [db.views, db.assessments], async () => {
        const existing = await db.views.get(id)
        if (!existing) throw new Error(`View ${id} not found`)
        const assessment = await draftOrThrow(existing.assessmentId)
        const definition = selectedViews(assessment).find((d) => d.id === existing.view)
        await db.views.put({
          ...existing,
          landmarks,
          calibration: calibration ?? existing.calibration,
          completed: reviewView(existing.view, landmarks, definition).complete,
        })
        await touch(existing.assessmentId)
      }),
    )
  },
}

export const imagesRepo = {
  get: (id: string): Promise<StoredImage | undefined> => db.images.get(id),
}
