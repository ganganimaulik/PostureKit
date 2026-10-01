// Read side for M2 (patient timeline). Creating and editing assessments arrives with capture (M3).

import { db } from './db'
import type { Assessment } from './types'

export const assessmentsRepo = {
  /** Newest first. */
  listForPatient: (patientId: string): Promise<Assessment[]> =>
    db.assessments.where('patientId').equals(patientId).reverse().sortBy('assessedAt'),

  countForPatient: (patientId: string): Promise<number> =>
    db.assessments.where('patientId').equals(patientId).count(),
}
