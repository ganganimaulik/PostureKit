import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Landmark } from '@/core'
import { assessmentsRepo, imagesRepo, viewsRepo, type CaptureInput } from './assessments'
import { db } from './db'
import { patientsRepo } from './patients'
import { blobBytes, bytesBlob, clearDatabase, patientInput } from './test-helpers'

beforeEach(clearDatabase)

async function draft() {
  const patient = await patientsRepo.create(patientInput())
  return assessmentsRepo.create({
    patientId: patient.id,
    protocol: 'standing',
    assessedAt: '2026-10-01',
    clinicianName: 'Dr Mehta',
  })
}

const capture = (assessmentId: string, overrides: Partial<CaptureInput> = {}): CaptureInput => ({
  assessmentId,
  view: 'anterior',
  image: bytesBlob([0xff, 0xd8, 1], 'image/jpeg'),
  width: 1000,
  height: 1500,
  landmarks: [{ id: 'EAR_R', x: 1, y: 2, source: 'ai', confirmed: false, confidence: 0.9 }],
  calibration: { rollCorrectionDeg: 0 },
  poseModel: 'fake-1',
  captureWarnings: [],
  ...overrides,
})

describe('assessmentsRepo', () => {
  it('creates a draft and lists it for the patient', async () => {
    const assessment = await draft()
    expect(assessment).toMatchObject({
      status: 'draft',
      protocol: 'standing',
      clinicianName: 'Dr Mehta',
    })
    expect(await assessmentsRepo.get(assessment.id)).toEqual(assessment)
    expect(await assessmentsRepo.listForPatient(assessment.patientId)).toEqual([assessment])
  })

  it('updates setup details, but not the protocol once photos exist', async () => {
    const assessment = await draft()
    const updated = await assessmentsRepo.update(assessment.id, {
      complaint: 'Neck pain',
      protocol: 'sitting',
    })
    expect(updated).toMatchObject({ complaint: 'Neck pain', protocol: 'sitting' })
    await assessmentsRepo.update(assessment.id, { protocol: 'standing' })
    await viewsRepo.saveCapture(capture(assessment.id))
    await expect(assessmentsRepo.update(assessment.id, { protocol: 'sitting' })).rejects.toThrow(
      "The protocol can't change after photos have been added.",
    )
    await expect(assessmentsRepo.update('missing', {})).rejects.toThrow('not found')
  })

  it('remove deletes its views, images and reports', async () => {
    const assessment = await draft()
    await viewsRepo.saveCapture(capture(assessment.id))
    await db.reports.add({
      id: 'r',
      assessmentId: assessment.id,
      pdf: bytesBlob([1], 'application/pdf'),
      createdAt: 'x',
    })
    await assessmentsRepo.remove(assessment.id)
    for (const table of [db.assessments, db.views, db.images, db.reports]) {
      expect(await table.count(), table.name).toBe(0)
    }
    expect(await patientsRepo.count()).toBe(1)
  })
})

describe('viewsRepo', () => {
  it('saves a capture with its image, and a retake replaces the image row', async () => {
    const assessment = await draft()
    const first = await viewsRepo.saveCapture(capture(assessment.id))
    expect(first).toMatchObject({
      view: 'anterior',
      width: 1000,
      poseModel: 'fake-1',
      completed: false,
    })
    expect(await blobBytes((await imagesRepo.get(first.imageId ?? ''))?.blob as Blob)).toEqual([
      0xff, 0xd8, 1,
    ])

    const retake = await viewsRepo.saveCapture(
      capture(assessment.id, {
        image: bytesBlob([0xff, 0xd8, 2], 'image/jpeg'),
        captureWarnings: [{ code: 'too-small', message: 'Small' }],
      }),
    )
    expect(retake.id).toBe(first.id)
    expect(retake.imageId).not.toBe(first.imageId)
    expect(await db.images.count()).toBe(1)
    expect((await viewsRepo.get(assessment.id, 'anterior'))?.captureWarnings).toEqual([
      { code: 'too-small', message: 'Small' },
    ])
    expect(await viewsRepo.listForAssessment(assessment.id)).toHaveLength(1)
  })

  it('excludes a view with a reason and includes it again', async () => {
    const assessment = await draft()
    await viewsRepo.setExcluded(assessment.id, 'posterior_feet', "  Can't stand unaided ")
    expect((await viewsRepo.get(assessment.id, 'posterior_feet'))?.excludedReason).toBe(
      "Can't stand unaided",
    )

    await viewsRepo.saveCapture(capture(assessment.id))
    await viewsRepo.setExcluded(assessment.id, 'anterior', '')
    expect((await viewsRepo.get(assessment.id, 'anterior'))?.excludedReason).toBe('Excluded')
    await viewsRepo.setExcluded(assessment.id, 'anterior', null)
    const included = await viewsRepo.get(assessment.id, 'anterior')
    expect(included?.excludedReason).toBeUndefined()
    expect(included?.imageId).toBeDefined()

    // Including a view that was never captured or excluded changes nothing.
    await viewsRepo.setExcluded(assessment.id, 'posterior', null)
    expect(await viewsRepo.get(assessment.id, 'posterior')).toBeUndefined()
  })

  it('updates landmarks and recomputes completion', async () => {
    const assessment = await draft()
    const view = await viewsRepo.saveCapture(capture(assessment.id, { view: 'lateral_right' }))
    const confirmed: Landmark[] = ['TRAGUS', 'C7', 'HH', 'GT', 'LFE', 'LM'].map((id) => ({
      id,
      x: 1,
      y: 1,
      source: 'manual',
      confirmed: true,
    }))
    await viewsRepo.updateLandmarks(view.id, confirmed, {
      rollCorrectionDeg: 1.5,
      anteriorSign: -1,
    })
    expect(await db.views.get(view.id)).toMatchObject({
      completed: true,
      calibration: { rollCorrectionDeg: 1.5, anteriorSign: -1 },
    })
    await viewsRepo.updateLandmarks(view.id, confirmed.slice(1))
    expect(await db.views.get(view.id)).toMatchObject({
      completed: false,
      calibration: { rollCorrectionDeg: 1.5 },
    })
    await expect(viewsRepo.updateLandmarks('missing', [])).rejects.toThrow('not found')
  })
})

describe('finalize and reopen', () => {
  const snapshot = {
    results: { head_tilt: { value: 2.9, status: 'borderline' as const, range: null } },
    algorithmVersion: 'posture-test',
    observations: 'Head (front view): right side lower by 2.9°.',
    notes: 'Review in 6 weeks.',
  }

  it('stores the snapshot and makes the assessment read-only', async () => {
    const assessment = await draft()
    await viewsRepo.saveCapture(capture(assessment.id))
    const finalized = await assessmentsRepo.finalize(assessment.id, snapshot)
    expect(finalized).toMatchObject({ ...snapshot, status: 'finalized' })
    expect(finalized.finalizedAt).toBeDefined()

    const message = 'This assessment is finalized. Reopen it to make changes.'
    const [view] = await viewsRepo.listForAssessment(assessment.id)
    await expect(viewsRepo.updateLandmarks(view!.id, [])).rejects.toThrow(message)
    await expect(viewsRepo.saveCapture(capture(assessment.id))).rejects.toThrow(message)
    await expect(viewsRepo.setExcluded(assessment.id, 'posterior', 'x')).rejects.toThrow(message)
    await expect(assessmentsRepo.update(assessment.id, { complaint: 'x' })).rejects.toThrow(message)
    await expect(assessmentsRepo.saveReview(assessment.id, { notes: 'x' })).rejects.toThrow(message)
    await expect(assessmentsRepo.finalize(assessment.id, snapshot)).rejects.toThrow(message)
  })

  it('reopen goes back to draft and drops the snapshot', async () => {
    const assessment = await draft()
    await assessmentsRepo.finalize(assessment.id, snapshot)
    const reopened = await assessmentsRepo.reopen(assessment.id)
    expect(reopened.status).toBe('draft')
    expect(reopened).not.toHaveProperty('results')
    expect(reopened).not.toHaveProperty('algorithmVersion')
    expect(reopened).not.toHaveProperty('finalizedAt')
    expect(reopened).toMatchObject({ observations: snapshot.observations, notes: snapshot.notes })
    await expect(assessmentsRepo.reopen('missing')).rejects.toThrow('not found')
  })

  it('saves review text; null observations go back to the generated ones', async () => {
    const assessment = await draft()
    await assessmentsRepo.saveReview(assessment.id, { observations: 'Edited.', notes: 'Notes' })
    expect(await assessmentsRepo.get(assessment.id)).toMatchObject({
      observations: 'Edited.',
      notes: 'Notes',
    })
    await assessmentsRepo.saveReview(assessment.id, { observations: null })
    const saved = await assessmentsRepo.get(assessment.id)
    expect(saved).not.toHaveProperty('observations')
    expect(saved?.notes).toBe('Notes')
  })

  it('lists drafts by last change and finalized ones by finalize time', async () => {
    vi.useFakeTimers({ now: new Date('2026-10-01T09:00:00Z'), toFake: ['Date'] })
    try {
      const patient = await patientsRepo.create(patientInput())
      const input = {
        patientId: patient.id,
        protocol: 'standing' as const,
        assessedAt: '2026-10-01',
      }
      const first = await assessmentsRepo.create(input)
      vi.setSystemTime(new Date('2026-10-01T09:01:00Z'))
      const second = await assessmentsRepo.create(input)
      vi.setSystemTime(new Date('2026-10-01T09:02:00Z'))
      await assessmentsRepo.saveReview(first.id, { notes: 'touched' })
      expect((await assessmentsRepo.listDrafts()).map((a) => a.id)).toEqual([first.id, second.id])

      vi.setSystemTime(new Date('2026-10-01T09:03:00Z'))
      await assessmentsRepo.finalize(second.id, snapshot)
      vi.setSystemTime(new Date('2026-10-01T09:04:00Z'))
      await assessmentsRepo.finalize(first.id, snapshot)
      expect(await assessmentsRepo.listDrafts()).toEqual([])
      expect((await assessmentsRepo.listFinalized()).map((a) => a.id)).toEqual([
        first.id,
        second.id,
      ])
      expect(await assessmentsRepo.listFinalized(1)).toHaveLength(1)
      expect(await viewsRepo.listForAssessments([first.id, second.id])).toEqual([])
    } finally {
      vi.useRealTimers()
    }
  })
})

it('limits capture and locks a focused assessment after the first photo', async () => {
  const { id } = await draft()
  const focus = { name: 'Tilt', keys: ['head_tilt'] }
  await assessmentsRepo.update(id, { protocol: 'combined', focus })
  await expect(viewsRepo.saveCapture(capture(id, { view: 'posterior' }))).rejects.toThrow(
    'outside protocol',
  )
  const landmarks = ['EAR_R', 'EAR_L', 'ACR_R'].map((id) => ({
    id,
    x: 1,
    y: 2,
    source: 'manual' as const,
    confirmed: true,
  }))
  const view = await viewsRepo.saveCapture(capture(id, { landmarks }))
  expect(view.completed).toBe(true)
  expect(view.landmarks.map((l) => l.id)).toEqual(['EAR_R', 'EAR_L'])
  await expect(assessmentsRepo.update(id, { focus: undefined })).rejects.toThrow(
    "protocol can't change",
  )
})
