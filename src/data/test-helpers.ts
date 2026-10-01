// Test-only helpers for src/data (excluded from coverage).

import { allTables, db } from './db'
import type { Assessment, AssessmentView, PatientInput, Report, StoredImage } from './types'

export const clearDatabase = () => Promise.all(allTables().map((table) => table.clear()))

export const patientInput = (overrides: Partial<PatientInput> = {}): PatientInput => ({
  patientCode: 'P-0001',
  fullName: 'Asha Rao',
  sex: 'female',
  ...overrides,
})

export const bytesBlob = (bytes: number[], type: string) =>
  new Blob([new Uint8Array(bytes)], { type })

export const blobBytes = async (blob: Blob) => [...new Uint8Array(await blob.arrayBuffer())]

/** Seeds one assessment with a view, its image and a report for a patient. */
export async function seedAssessment(patientId: string, suffix: string) {
  const assessment: Assessment = {
    id: `assessment-${suffix}`,
    patientId,
    protocol: 'standing',
    status: 'draft',
    assessedAt: '2026-09-30',
    createdAt: '2026-09-30T10:00:00.000Z',
    updatedAt: '2026-09-30T10:00:00.000Z',
  }
  const image: StoredImage = {
    id: `image-${suffix}`,
    blob: bytesBlob([0xff, 0xd8, 0xff, suffix.length], 'image/jpeg'),
    createdAt: '2026-09-30T10:01:00.000Z',
  }
  const view: AssessmentView = {
    id: `view-${suffix}`,
    assessmentId: assessment.id,
    view: 'anterior',
    imageId: image.id,
    width: 1000,
    height: 2000,
    landmarks: [{ id: 'EAR_R', x: 400, y: 700, source: 'ai', confirmed: false, confidence: 0.9 }],
    calibration: { rollCorrectionDeg: 0 },
    completed: false,
  }
  const report: Report = {
    id: `report-${suffix}`,
    assessmentId: assessment.id,
    pdf: bytesBlob([0x25, 0x50, 0x44, 0x46], 'application/pdf'),
    createdAt: '2026-09-30T11:00:00.000Z',
  }
  await db.assessments.add(assessment)
  await db.images.add(image)
  await db.views.add(view)
  await db.reports.add(report)
  return { assessment, image, view, report }
}
