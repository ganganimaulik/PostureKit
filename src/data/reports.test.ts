import { beforeEach, describe, expect, it } from 'vitest'
import { assessmentsRepo } from './assessments'
import { db } from './db'
import { patientsRepo } from './patients'
import { reportsRepo } from './reports'
import { blobBytes, bytesBlob, clearDatabase, patientInput } from './test-helpers'

beforeEach(clearDatabase)

const snapshot = { results: {}, algorithmVersion: 'v', observations: '' }

async function finalized() {
  const patient = await patientsRepo.create(patientInput())
  const input = { patientId: patient.id, protocol: 'sitting' as const, assessedAt: '2026-10-01' }
  const before = await assessmentsRepo.create(input)
  const after = await assessmentsRepo.create(input)
  await assessmentsRepo.finalize(before.id, snapshot)
  await assessmentsRepo.finalize(after.id, snapshot)
  return { before, after }
}

describe('reportsRepo', () => {
  it('keeps one report per assessment and one per comparison, replacing on regenerate', async () => {
    const { before, after } = await finalized()
    await reportsRepo.save({ assessmentId: after.id, pdf: bytesBlob([1], 'application/pdf') })
    const second = await reportsRepo.save({
      assessmentId: after.id,
      pdf: bytesBlob([2], 'application/pdf'),
    })
    const comparison = await reportsRepo.save({
      assessmentId: after.id,
      compareAssessmentId: before.id,
      pdf: bytesBlob([3], 'application/pdf'),
    })
    expect(await db.reports.count()).toBe(2)
    expect((await reportsRepo.latest(after.id))?.id).toBe(second.id)
    expect(await blobBytes((await reportsRepo.latest(after.id))!.pdf)).toEqual([2])
    expect((await reportsRepo.latest(after.id, before.id))?.id).toBe(comparison.id)
    expect(await reportsRepo.latest(before.id)).toBeUndefined()
  })

  it('hides legacy PDFs older than either finalization until regenerated', async () => {
    const { before, after } = await finalized()
    const pdf = bytesBlob([1], 'application/pdf')
    await reportsRepo.save({ assessmentId: before.id, pdf })
    await reportsRepo.save({ assessmentId: after.id, pdf })
    await reportsRepo.save({ assessmentId: after.id, compareAssessmentId: before.id, pdf })
    await db.assessments.update(before.id, { finalizedAt: '2099-01-01T00:00:00.000Z' })
    expect(await reportsRepo.latest(before.id)).toBeUndefined()
    expect(await reportsRepo.latest(after.id, before.id)).toBeUndefined()
    expect(await reportsRepo.latest(after.id)).toBeDefined()
  })

  it('only reports on finalized assessments', async () => {
    const patient = await patientsRepo.create(patientInput())
    const draft = await assessmentsRepo.create({
      patientId: patient.id,
      protocol: 'standing',
      assessedAt: '2026-10-01',
    })
    await expect(
      reportsRepo.save({ assessmentId: draft.id, pdf: bytesBlob([1], 'application/pdf') }),
    ).rejects.toThrow('Reports are made from finalized assessments.')
  })

  it('deletes a report', async () => {
    const { after } = await finalized()
    const report = await reportsRepo.save({
      assessmentId: after.id,
      pdf: bytesBlob([1], 'application/pdf'),
    })
    await reportsRepo.remove(report.id)
    expect(await reportsRepo.latest(after.id)).toBeUndefined()
  })

  it('sums and deletes every stored PDF', async () => {
    const { before, after } = await finalized()
    await reportsRepo.save({ assessmentId: before.id, pdf: bytesBlob([1, 2], 'application/pdf') })
    await reportsRepo.save({ assessmentId: after.id, pdf: bytesBlob([3, 4, 5], 'application/pdf') })
    expect(await reportsRepo.summary()).toEqual({ count: 2, bytes: 5 })
    await reportsRepo.removeAll()
    expect(await reportsRepo.summary()).toEqual({ count: 0, bytes: 0 })
  })

  it('reopening drops the reports that showed its results', async () => {
    const { before, after } = await finalized()
    await reportsRepo.save({ assessmentId: before.id, pdf: bytesBlob([1], 'application/pdf') })
    await reportsRepo.save({ assessmentId: after.id, pdf: bytesBlob([2], 'application/pdf') })
    await reportsRepo.save({
      assessmentId: after.id,
      compareAssessmentId: before.id,
      pdf: bytesBlob([3], 'application/pdf'),
    })
    await assessmentsRepo.reopen(before.id)
    expect(await reportsRepo.latest(before.id)).toBeUndefined()
    expect(await reportsRepo.latest(after.id, before.id)).toBeUndefined()
    expect(await reportsRepo.latest(after.id)).toBeDefined()
  })
})
