import { beforeEach, describe, expect, it } from 'vitest'
import { assessmentsRepo } from './assessments'
import { db } from './db'
import { DuplicatePatientCodeError } from './errors'
import { formatPatientCode, nextCodeAfter, normalizePatientCode, patientsRepo } from './patients'
import { clearDatabase, patientInput, seedAssessment } from './test-helpers'

beforeEach(clearDatabase)

describe('patient codes', () => {
  it('normalizes: trimmed, single spaces, upper-case', () => {
    expect(normalizePatientCode('  opd  12 ')).toBe('OPD 12')
    expect(normalizePatientCode('p-0007')).toBe('P-0007')
  })

  it('generates the next P-number above the highest in use', () => {
    expect(nextCodeAfter([])).toBe('P-0001')
    expect(nextCodeAfter(['P-0001', 'P-0009', 'OPD-55'])).toBe('P-0010')
    expect(nextCodeAfter(['P-9999'])).toBe('P-10000')
    expect(formatPatientCode(42)).toBe('P-0042')
  })

  it('nextPatientCode reads the codes in the database', async () => {
    expect(await patientsRepo.nextPatientCode()).toBe('P-0001')
    await patientsRepo.create(patientInput({ patientCode: 'P-0004' }))
    await patientsRepo.create(patientInput({ patientCode: 'CUSTOM-1' }))
    expect(await patientsRepo.nextPatientCode()).toBe('P-0005')
  })
})

describe('patientsRepo', () => {
  it('creates a patient with id, timestamps and cleaned fields', async () => {
    const patient = await patientsRepo.create(
      patientInput({ patientCode: ' p-0001 ', fullName: '  Asha Rao ', phone: '  ', notes: '' }),
    )
    expect(patient.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(patient).toMatchObject({ patientCode: 'P-0001', fullName: 'Asha Rao', sex: 'female' })
    expect(patient.phone).toBeUndefined()
    expect(patient.notes).toBeUndefined()
    expect(patient.createdAt).toBe(patient.updatedAt)
    expect(await patientsRepo.get(patient.id)).toEqual(patient)
    expect(await patientsRepo.count()).toBe(1)
  })

  it('rejects duplicate codes, ignoring case and spacing', async () => {
    await patientsRepo.create(patientInput({ patientCode: 'P-0001' }))
    await expect(patientsRepo.create(patientInput({ patientCode: 'p-0001 ' }))).rejects.toThrow(
      DuplicatePatientCodeError,
    )
    expect(await patientsRepo.isCodeTaken('p-0001')).toBe(true)
    expect(await patientsRepo.isCodeTaken('P-0002')).toBe(false)
    expect(await patientsRepo.count()).toBe(1)
  })

  it('updates in place, keeping createdAt; a patient can keep its own code', async () => {
    const created = await patientsRepo.create(patientInput())
    await new Promise((resolve) => setTimeout(resolve, 5))
    const updated = await patientsRepo.update(
      created.id,
      patientInput({ fullName: 'Asha R. Rao', heightCm: 162.5, dob: '1990-04-12' }),
    )
    expect(updated).toMatchObject({
      id: created.id,
      patientCode: 'P-0001',
      fullName: 'Asha R. Rao',
      heightCm: 162.5,
      dob: '1990-04-12',
      createdAt: created.createdAt,
    })
    expect(updated.updatedAt > created.updatedAt).toBe(true)
    expect(await patientsRepo.isCodeTaken('P-0001', created.id)).toBe(false)
  })

  it('rejects an update to a code another patient has', async () => {
    await patientsRepo.create(patientInput({ patientCode: 'P-0001' }))
    const other = await patientsRepo.create(patientInput({ patientCode: 'P-0002' }))
    await expect(
      patientsRepo.update(other.id, patientInput({ patientCode: 'P-0001' })),
    ).rejects.toThrow('Patient code P-0001 is already used by another patient.')
    await expect(patientsRepo.update('missing', patientInput())).rejects.toThrow('not found')
  })

  it('the unique index also guards codes written around the repository', async () => {
    await patientsRepo.create(patientInput({ patientCode: 'P-0001' }))
    await expect(
      db.patients.add({ ...patientInput(), id: 'x', createdAt: 'a', updatedAt: 'a' }),
    ).rejects.toMatchObject({ name: 'ConstraintError' })
  })

  it('lists most recently updated first and searches name or code', async () => {
    const asha = await patientsRepo.create(
      patientInput({ patientCode: 'P-0001', fullName: 'Asha Rao' }),
    )
    await new Promise((resolve) => setTimeout(resolve, 5))
    await patientsRepo.create(patientInput({ patientCode: 'P-0002', fullName: 'Vikram Shah' }))
    expect((await patientsRepo.list()).map((p) => p.fullName)).toEqual(['Vikram Shah', 'Asha Rao'])

    await new Promise((resolve) => setTimeout(resolve, 5))
    await patientsRepo.update(
      asha.id,
      patientInput({ patientCode: 'P-0001', fullName: 'Asha Rao' }),
    )
    expect((await patientsRepo.list())[0]?.fullName).toBe('Asha Rao')

    expect((await patientsRepo.list('  SHAH ')).map((p) => p.patientCode)).toEqual(['P-0002'])
    expect((await patientsRepo.list('p-0001')).map((p) => p.fullName)).toEqual(['Asha Rao'])
    expect(await patientsRepo.list('nobody')).toEqual([])
  })

  it('remove cascades to assessments, views, images and reports of that patient only', async () => {
    const asha = await patientsRepo.create(patientInput({ patientCode: 'P-0001' }))
    const vikram = await patientsRepo.create(
      patientInput({ patientCode: 'P-0002', fullName: 'Vikram' }),
    )
    await seedAssessment(asha.id, 'a1')
    await seedAssessment(asha.id, 'a2')
    const kept = await seedAssessment(vikram.id, 'v1')
    await db.images.add({ ...kept.image, id: 'orphan-from-an-old-merge' })

    await patientsRepo.remove(asha.id)

    expect(await patientsRepo.get(asha.id)).toBeUndefined()
    expect(await db.assessments.toArray()).toEqual([kept.assessment])
    expect((await db.views.toArray()).map((v) => v.id)).toEqual([kept.view.id])
    expect((await db.images.toArray()).map((i) => i.id)).toEqual([kept.image.id])
    expect((await db.reports.toArray()).map((r) => r.id)).toEqual([kept.report.id])
    expect(await assessmentsRepo.countForPatient(vikram.id)).toBe(1)
  })
})

describe('assessmentsRepo', () => {
  it('lists a patient’s assessments newest first', async () => {
    const patient = await patientsRepo.create(patientInput())
    const first = await seedAssessment(patient.id, 'first')
    await db.assessments.put({ ...first.assessment, id: 'later', assessedAt: '2026-10-01' })
    const list = await assessmentsRepo.listForPatient(patient.id)
    expect(list.map((a) => a.id)).toEqual(['later', 'assessment-first'])
    expect(await assessmentsRepo.listForPatient('nobody')).toEqual([])
  })
})
