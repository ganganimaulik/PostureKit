import { db } from './db'
import { guardStorage } from './errors'
import { newId, nowIso } from './ids'
import type { Report } from './types'

export interface NewReport {
  assessmentId: string
  /** Set for a comparison report: the earlier assessment. */
  compareAssessmentId?: string
  pdf: Blob
}

const samePair = (report: Report, compareAssessmentId: string | undefined) =>
  (report.compareAssessmentId ?? null) === (compareAssessmentId ?? null)

/**
 * Generated PDFs (docs/SPEC.md §10). One per assessment, and one per comparison pair:
 * regenerating replaces the previous file, so old reports don't fill the browser's storage.
 */
export const reportsRepo = {
  /** The report for an assessment, or for its comparison with another. */
  async latest(assessmentId: string, compareAssessmentId?: string): Promise<Report | undefined> {
    const reports = await db.reports.where('assessmentId').equals(assessmentId).toArray()
    return reports
      .filter((report) => samePair(report, compareAssessmentId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  },

  async save(input: NewReport): Promise<Report> {
    return guardStorage(() =>
      db.transaction('rw', [db.reports, db.assessments], async () => {
        for (const id of [input.assessmentId, input.compareAssessmentId]) {
          if (id === undefined) continue
          const assessment = await db.assessments.get(id)
          if (assessment?.status !== 'finalized') {
            throw new Error('Reports are made from finalized assessments.')
          }
        }
        const old = await db.reports.where('assessmentId').equals(input.assessmentId).toArray()
        await db.reports.bulkDelete(
          old.filter((r) => samePair(r, input.compareAssessmentId)).map((r) => r.id),
        )
        const report: Report = { id: newId(), ...input, createdAt: nowIso() }
        await db.reports.add(report)
        return report
      }),
    )
  },

  /** Frees the space; the report can be made again from the finalized results. */
  remove: (id: string): Promise<void> => db.reports.delete(id),
}
