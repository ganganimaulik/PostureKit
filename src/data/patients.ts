import { db } from './db'
import { DuplicatePatientCodeError, guardStorage } from './errors'
import { newId, nowIso } from './ids'
import type { Patient, PatientInput } from './types'

/** Codes are stored trimmed, with single spaces, upper-case: "p-0001 " and "P-0001" clash. */
export const normalizePatientCode = (code: string): string =>
  code.trim().replace(/\s+/g, ' ').toUpperCase()

const GENERATED_CODE = /^P-(\d+)$/

export const formatPatientCode = (n: number): string => `P-${String(n).padStart(4, '0')}`

/** The next generated code: one above the highest P-number in use (P-0001 when there is none). */
export function nextCodeAfter(codes: Iterable<string>): string {
  let highest = 0
  for (const code of codes) {
    const match = GENERATED_CODE.exec(code)
    if (match) highest = Math.max(highest, Number(match[1]))
  }
  return formatPatientCode(highest + 1)
}

const isConstraintError = (error: unknown): boolean =>
  error instanceof Error && error.name === 'ConstraintError'

/** Drops empty optional text so it's stored as absent. */
function clean(input: PatientInput): PatientInput {
  const text = (v: string | undefined) => (v?.trim() ? v.trim() : undefined)
  return {
    patientCode: normalizePatientCode(input.patientCode),
    fullName: input.fullName.trim(),
    sex: input.sex,
    dob: text(input.dob),
    heightCm: input.heightCm,
    phone: text(input.phone),
    email: text(input.email),
    notes: text(input.notes),
  }
}

async function codeOwner(code: string): Promise<Patient | undefined> {
  return db.patients.where('patientCode').equals(normalizePatientCode(code)).first()
}

async function write(patient: Patient, exceptId?: string): Promise<Patient> {
  try {
    return await guardStorage(() =>
      db.transaction('rw', db.patients, async () => {
        const owner = await codeOwner(patient.patientCode)
        if (owner && owner.id !== exceptId) throw new DuplicatePatientCodeError(patient.patientCode)
        await db.patients.put(patient)
        return patient
      }),
    )
  } catch (error) {
    // The unique index catches a clash the check above missed (e.g. another tab).
    if (isConstraintError(error)) throw new DuplicatePatientCodeError(patient.patientCode)
    throw error
  }
}

export const patientsRepo = {
  /** Most recently updated first; `search` matches name or code, ignoring case. */
  async list(search = ''): Promise<Patient[]> {
    const patients = await db.patients.orderBy('updatedAt').reverse().toArray()
    const query = search.trim().toLowerCase()
    if (!query) return patients
    return patients.filter(
      (p) =>
        p.fullName.toLowerCase().includes(query) || p.patientCode.toLowerCase().includes(query),
    )
  },

  get: (id: string): Promise<Patient | undefined> => db.patients.get(id),

  count: (): Promise<number> => db.patients.count(),

  async nextPatientCode(): Promise<string> {
    return nextCodeAfter((await db.patients.orderBy('patientCode').keys()).map(String))
  },

  /** Whether another patient (not `exceptId`) already has this code. */
  async isCodeTaken(code: string, exceptId?: string): Promise<boolean> {
    const owner = await codeOwner(code)
    return owner !== undefined && owner.id !== exceptId
  },

  async create(input: PatientInput): Promise<Patient> {
    const now = nowIso()
    return write({ ...clean(input), id: newId(), createdAt: now, updatedAt: now })
  },

  async update(id: string, input: PatientInput): Promise<Patient> {
    const existing = await db.patients.get(id)
    if (!existing) throw new Error(`Patient ${id} not found`)
    return write({ ...clean(input), id, createdAt: existing.createdAt, updatedAt: nowIso() }, id)
  },

  /** Deletes the patient and everything that belongs to them, in one transaction. */
  async remove(id: string): Promise<void> {
    await db.transaction(
      'rw',
      [db.patients, db.assessments, db.views, db.images, db.reports, db.movements],
      async () => {
        const assessmentIds = await db.assessments.where('patientId').equals(id).primaryKeys()
        const views = await db.views.where('assessmentId').anyOf(assessmentIds).toArray()
        await db.views.bulkDelete(views.map((v) => v.id))
        // Old merges could leave images with no owner. Sweep by ID without loading blobs.
        const unused = new Set(await db.images.toCollection().primaryKeys())
        await db.views.each((view) => {
          if (view.imageId) unused.delete(view.imageId)
        })
        await db.images.bulkDelete([...unused])
        await db.movements.where('patientId').equals(id).delete()
        await db.reports.where('assessmentId').anyOf(assessmentIds).delete()
        await db.assessments.bulkDelete(assessmentIds)
        await db.patients.delete(id)
      },
    )
  },
}
