import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { editorStoreFor, markSaving } from '@/features/editor/store-cache'
import { assessmentsRepo, viewsRepo } from './assessments'
import {
  backupFilename,
  createBackup,
  importBackup,
  readBackup,
  upgradeBackupData,
  type BackupContents,
} from './backup'
import { allTables, db, SCHEMA_VERSION } from './db'
import { BackupError, StorageFullError } from './errors'
import { deleteAllData } from './maintenance'
import { patientsRepo } from './patients'
import { reportsRepo } from './reports'
import { settingsRepo } from './settings'
import { blobBytes, bytesBlob, clearDatabase, patientInput, seedAssessment } from './test-helpers'

beforeEach(clearDatabase)
afterEach(() => {
  vi.restoreAllMocks()
})

/** Every table, with Blobs turned into { type, bytes } so snapshots compare by content. */
async function snapshot() {
  const plain = async (value: unknown): Promise<unknown> => {
    if (value instanceof Blob) return { type: value.type, bytes: await blobBytes(value) }
    if (Array.isArray(value)) return Promise.all(value.map(plain))
    if (value && typeof value === 'object') {
      const entries = await Promise.all(
        Object.entries(value).map(async ([k, v]) => [k, await plain(v)] as const),
      )
      return Object.fromEntries(entries)
    }
    return value
  }
  const tables = await Promise.all(
    allTables().map(async (t) => [t.name, await plain(await t.toArray())] as const),
  )
  return Object.fromEntries(tables)
}

async function seedEverything() {
  await settingsRepo.completeSetup({
    clinicName: 'Spine Care',
    logo: bytesBlob([137, 80, 78, 71, 1, 2], 'image/png'),
    defaultClinicianName: 'Dr Mehta',
  })
  await settingsRepo.recordBackup('2026-09-01T00:00:00.000Z')
  const asha = await patientsRepo.create(
    patientInput({ patientCode: 'P-0001', fullName: 'Asha Rao' }),
  )
  const vikram = await patientsRepo.create(
    patientInput({ patientCode: 'P-0002', fullName: 'Vikram Shah', sex: 'male', heightCm: 175 }),
  )
  await seedAssessment(asha.id, 'a1')
  await seedAssessment(vikram.id, 'v1')
  await db.referenceRanges.put({
    measurementId: 'q_angle',
    sex: 'male',
    normalMin: 11,
    normalMax: 16,
  })
  return { asha, vikram }
}

function zipOf(files: Record<string, unknown>): Blob {
  const encoded = Object.fromEntries(
    Object.entries(files).map(([path, value]) => [
      path,
      value instanceof Uint8Array
        ? value
        : strToU8(typeof value === 'string' ? value : JSON.stringify(value)),
    ]),
  )
  return new Blob([zipSync(encoded)], { type: 'application/zip' })
}

async function exportedFiles() {
  const { blob } = await createBackup()
  return unzipSync(new Uint8Array(await blob.arrayBuffer()))
}

describe('createBackup', () => {
  it('writes the manifest, data.json without blobs, images, reports and the logo', async () => {
    await seedEverything()
    const { filename, counts } = await createBackup(new Date(2026, 9, 1, 9, 30))
    expect(filename).toBe('posturekit-backup-2026-10-01.zip')
    expect(counts).toEqual({
      settings: 1,
      patients: 2,
      assessments: 2,
      views: 2,
      images: 2,
      referenceRanges: 1,
      reports: 2,
      movements: 0,
    })

    const files = await exportedFiles()
    expect(Object.keys(files).sort()).toEqual(
      [
        'data.json',
        'images/image-a1.jpg',
        'images/image-v1.jpg',
        'logo.png',
        'manifest.json',
        'reports/report-a1.pdf',
        'reports/report-v1.pdf',
      ].sort(),
    )
    const manifest = JSON.parse(strFromU8(files['manifest.json'] as Uint8Array))
    expect(manifest).toMatchObject({ app: 'PostureKit', schemaVersion: SCHEMA_VERSION, counts })
    const data = JSON.parse(strFromU8(files['data.json'] as Uint8Array))
    expect(data.settings[0].logo).toEqual({ file: 'logo.png', type: 'image/png' })
    expect(data.images[0].blob).toMatchObject({ type: 'image/jpeg' })
    expect([...(files['logo.png'] as Uint8Array)]).toEqual([137, 80, 78, 71, 1, 2])
  })

  it('names the file with the local date', () => {
    expect(backupFilename(new Date(2027, 0, 5, 23, 59))).toBe('posturekit-backup-2027-01-05.zip')
  })
})

describe('round trip', () => {
  it('discards cached edits and undo history when restoring an earlier copy of the same photo', async () => {
    const patient = await patientsRepo.create(patientInput())
    const { view } = await seedAssessment(patient.id, 'restore')
    const backup = await readBackup((await createBackup()).blob)
    const store = editorStoreFor(view)
    store.getState().move('EAR_R', { x: 456, y: 700 })
    const { landmarks, calibration } = store.getState()
    markSaving(view.id, { landmarks, calibration })
    await viewsRepo.updateLandmarks(view.id, landmarks, calibration)
    await importBackup(backup, 'replace')
    const restored = await db.views.get(view.id)
    if (!restored) throw new Error('missing view')
    const state = editorStoreFor(restored).getState()
    expect(state.landmarks).toEqual(view.landmarks)
    expect(state.past).toHaveLength(0)
  })

  it('keeps legacy orphan photos out of exports and replacement imports', async () => {
    const { asha } = await seedEverything()
    const { image } = await seedAssessment(asha.id, 'extra')
    const orphan = { ...image, id: 'unlinked' }
    await db.images.add(orphan)
    const backup = await readBackup((await createBackup()).blob)
    expect(backup.rows.images.map((i) => i.id)).not.toContain(orphan.id)
    backup.rows.images.push(orphan)
    const result = await importBackup(backup, 'replace')
    expect(result.skipped.images).toBe(1)
    expect(await db.images.get(orphan.id)).toBeUndefined()
  })

  it('export → delete all → import (replace) restores everything, blobs included', async () => {
    await seedEverything()
    const before = await snapshot()
    const { blob } = await createBackup()

    await deleteAllData()
    expect(await patientsRepo.count()).toBe(0)

    const contents = await readBackup(blob)
    expect(contents.counts.patients).toBe(2)
    const summary = await importBackup(contents, 'replace')
    expect(summary).toMatchObject({ mode: 'replace', renamedCodes: [] })
    expect(summary.added).toEqual(contents.counts)

    // Identical, except that the restored data's last backup is the file it came from.
    const after = await snapshot()
    const [settings] = after.settings as { lastBackupAt?: string }[]
    expect(settings?.lastBackupAt).toBe(contents.manifest.exportedAt)
    const [settingsBefore] = before.settings as object[]
    expect(after).toEqual({
      ...before,
      settings: [{ ...settingsBefore, lastBackupAt: contents.manifest.exportedAt }],
    })
  })

  it('replace removes data that is not in the backup', async () => {
    await seedEverything()
    const contents = await readBackup((await createBackup()).blob)
    await patientsRepo.create(patientInput({ patientCode: 'P-0099', fullName: 'Added later' }))
    await importBackup(contents, 'replace')
    expect((await patientsRepo.list()).map((p) => p.patientCode).sort()).toEqual([
      'P-0001',
      'P-0002',
    ])
  })
})

describe('merge', () => {
  it('skips a replaced photo and leaves no photos behind after patient deletion', async () => {
    const patient = await patientsRepo.create(patientInput())
    const { view, assessment, image } = await seedAssessment(patient.id, 'retake')
    const backup = await readBackup((await createBackup()).blob)
    const captured = await viewsRepo.saveCapture({
      assessmentId: assessment.id,
      view: view.view,
      width: 600,
      height: 900,
      image: image.blob,
      landmarks: [],
      calibration: view.calibration,
      poseModel: 'fake',
      captureWarnings: [],
    })
    const result = await importBackup(backup, 'merge')
    expect(result.skipped.images).toBe(1)
    expect(await db.images.toCollection().primaryKeys()).toEqual([captured.imageId])
    await patientsRepo.remove(patient.id)
    expect(await db.images.count()).toBe(0)
  })

  it('skips stale PDFs for a revised assessment and its comparisons, but restores matching PDFs', async () => {
    const patient = await patientsRepo.create(patientInput())
    const input = { patientId: patient.id, protocol: 'sitting' as const, assessedAt: '2026-10-01' }
    const first = await assessmentsRepo.create(input)
    const second = await assessmentsRepo.create(input)
    const snapshot = { results: {}, algorithmVersion: 'v1', observations: 'old' }
    await assessmentsRepo.finalize(first.id, snapshot)
    await assessmentsRepo.finalize(second.id, snapshot)
    const pdf = bytesBlob([1], 'application/pdf')
    await reportsRepo.save({ assessmentId: first.id, pdf })
    const valid = await reportsRepo.save({ assessmentId: second.id, pdf })
    await reportsRepo.save({ assessmentId: second.id, compareAssessmentId: first.id, pdf })
    const backup = await readBackup((await createBackup()).blob)
    await assessmentsRepo.reopen(first.id)
    await assessmentsRepo.finalize(first.id, { ...snapshot, observations: 'revised' })
    await reportsRepo.remove(valid.id)
    const result = await importBackup(backup, 'merge')
    expect(result.skipped.reports).toBe(2)
    expect(await reportsRepo.latest(first.id)).toBeUndefined()
    expect(await reportsRepo.latest(second.id, first.id)).toBeUndefined()
    expect((await reportsRepo.latest(second.id))?.id).toBe(valid.id)
    const regenerated = await reportsRepo.save({ assessmentId: second.id, pdf })
    await importBackup(backup, 'merge')
    expect(await db.reports.toCollection().primaryKeys()).toEqual([regenerated.id])
  })

  it('skips existing IDs, renames clashing codes and keeps the current clinic settings', async () => {
    const { asha } = await seedEverything()
    const contents: BackupContents = await readBackup((await createBackup()).blob)

    await deleteAllData()
    await settingsRepo.completeSetup({ clinicName: 'New Clinic' })
    // Same patient (same id) as in the backup…
    await db.patients.add({ ...asha })
    // …and a different patient who now has the backup's P-0002.
    await patientsRepo.create(patientInput({ patientCode: 'P-0002', fullName: 'Someone else' }))
    await seedAssessment(asha.id, 'a1')

    const summary = await importBackup(contents, 'merge')
    expect(summary.mode).toBe('merge')
    expect(summary.renamedCodes).toEqual([{ from: 'P-0002', to: 'P-0003' }])
    expect(summary.added).toMatchObject({
      settings: 0,
      patients: 1,
      assessments: 1,
      views: 1,
      images: 1,
      reports: 1,
      movements: 0,
      referenceRanges: 1,
    })
    expect(summary.skipped).toMatchObject({
      settings: 1,
      patients: 1,
      assessments: 1,
      views: 1,
      images: 1,
      reports: 1,
      movements: 0,
    })

    expect((await settingsRepo.get())?.clinicName).toBe('New Clinic')
    const byName = Object.fromEntries(
      (await patientsRepo.list()).map((p) => [p.fullName, p.patientCode]),
    )
    expect(byName).toEqual({
      'Asha Rao': 'P-0001',
      'Someone else': 'P-0002',
      'Vikram Shah': 'P-0003',
    })
    expect(await db.assessments.count()).toBe(2)
    expect(await db.images.count()).toBe(2)
  })

  it('skips a view whose assessment already has that view', async () => {
    await seedEverything()
    const contents = await readBackup((await createBackup()).blob)
    // The same slot (assessment + view) under a different view id.
    const existing = await db.views.get('view-a1')
    if (!existing) throw new Error('seed missing')
    await db.views.delete('view-a1')
    await db.views.add({ ...existing, id: 'other-view-id' })

    const summary = await importBackup(contents, 'merge')
    expect(summary.skipped.views).toBe(2) // view-v1 by id, view-a1 by its slot
    expect(await db.views.where('assessmentId').equals('assessment-a1').count()).toBe(1)
  })
})

describe('readBackup validation', () => {
  const manifest = (overrides: Record<string, unknown> = {}) => ({
    app: 'PostureKit',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: '2026-10-01T00:00:00.000Z',
    counts: {
      settings: 0,
      patients: 0,
      assessments: 0,
      views: 0,
      images: 0,
      referenceRanges: 0,
      reports: 0,
      movements: 0,
    },
    ...overrides,
  })
  const emptyData = {
    settings: [],
    patients: [],
    assessments: [],
    views: [],
    images: [],
    referenceRanges: [],
    reports: [],
    movements: [],
  }

  const expectRejects = (file: Blob, message: string | RegExp) =>
    expect(readBackup(file)).rejects.toThrow(message)

  it('opens original backups without movement rows or counts', async () => {
    const old = manifest({ schemaVersion: 1 })
    const contents = await readBackup(
      zipOf({
        'manifest.json': { ...old, counts: { ...old.counts, movements: undefined } },
        'data.json': { ...emptyData, movements: undefined },
      }),
    )
    expect(contents.rows.movements).toEqual([])
  })

  it('accepts an empty backup', async () => {
    const contents = await readBackup(
      zipOf({ 'manifest.json': manifest(), 'data.json': emptyData }),
    )
    expect(contents.counts.patients).toBe(0)
  })

  it('rejects files that are not PostureKit backups', async () => {
    await expectRejects(new Blob(['not a zip']), "This file isn't a PostureKit backup.")
    await expectRejects(zipOf({ 'data.json': emptyData }), "isn't a PostureKit backup")
    await expectRejects(
      zipOf({ 'manifest.json': manifest({ app: 'Other' }), 'data.json': emptyData }),
      "isn't a PostureKit backup",
    )
    await expectRejects(
      zipOf({ 'manifest.json': '{oops', 'data.json': emptyData }),
      'incomplete or damaged',
    )
  })

  it('rejects backups from a newer version', async () => {
    await expectRejects(
      zipOf({
        'manifest.json': manifest({ schemaVersion: SCHEMA_VERSION + 1 }),
        'data.json': emptyData,
      }),
      'newer version of PostureKit',
    )
  })

  it('rejects damaged data: bad rows, missing files, wrong counts', async () => {
    await expectRejects(zipOf({ 'manifest.json': manifest() }), 'incomplete or damaged')
    await expectRejects(
      zipOf({
        'manifest.json': manifest({ counts: { ...manifest().counts, patients: 1 } }),
        'data.json': { ...emptyData, patients: [{ id: 'x' }] },
      }),
      'incomplete or damaged',
    )
    await expectRejects(
      zipOf({
        'manifest.json': manifest({ counts: { ...manifest().counts, images: 1 } }),
        'data.json': {
          ...emptyData,
          images: [
            { id: 'i', createdAt: 'now', blob: { file: 'images/i.jpg', type: 'image/jpeg' } },
          ],
        },
      }),
      'incomplete or damaged',
    )
    await expectRejects(
      zipOf({
        'manifest.json': manifest({ counts: { ...manifest().counts, patients: 3 } }),
        'data.json': emptyData,
      }),
      'incomplete or damaged',
    )
    await expect(readBackup(new Blob(['x']))).rejects.toBeInstanceOf(BackupError)
  })
})

describe('upgradeBackupData', () => {
  it('applies migrations from the backup version up to the current one', () => {
    const migrations = {
      1: (d: unknown) => ({ ...(d as object), v2: true }),
      2: (d: unknown) => ({ ...(d as object), v3: true }),
    }
    expect(upgradeBackupData({ a: 1 }, 1, migrations, 3)).toEqual({ a: 1, v2: true, v3: true })
    expect(upgradeBackupData({ a: 1 }, 3, migrations, 3)).toEqual({ a: 1 })
    expect(() => upgradeBackupData({}, 0, migrations, 3)).toThrow(
      "schema version 0 can't be upgraded",
    )
  })
})

describe('importBackup errors', () => {
  it('reports a full disk as StorageFullError', async () => {
    const contents = await readBackup(
      zipOf({
        'manifest.json': {
          app: 'PostureKit',
          schemaVersion: SCHEMA_VERSION,
          exportedAt: 'x',
          counts: {
            settings: 0,
            patients: 0,
            assessments: 0,
            views: 0,
            images: 0,
            referenceRanges: 0,
            reports: 0,
            movements: 0,
          },
        },
        'data.json': {
          settings: [],
          patients: [],
          assessments: [],
          views: [],
          images: [],
          referenceRanges: [],
          reports: [],
          movements: [],
        },
      }),
    )
    vi.spyOn(db, 'transaction').mockRejectedValueOnce(
      Object.assign(new Error('full'), { name: 'QuotaExceededError' }),
    )
    await expect(importBackup(contents, 'replace')).rejects.toBeInstanceOf(StorageFullError)
  })
})

it('keeps assessment selections independent of saved templates across backup and restore', async () => {
  const patient = await patientsRepo.create(patientInput())
  const focus = { name: 'Tilt', keys: ['head_tilt'] }
  const { id } = await assessmentsRepo.create({
    patientId: patient.id,
    protocol: 'combined',
    focus,
    assessedAt: '2026-10-01',
  })
  const updated = { ...focus, keys: ['head_tilt', 'shoulder_level_ant'] }
  await settingsRepo.saveTemplates([updated])
  const backup = await readBackup((await createBackup()).blob)
  await clearDatabase()
  await importBackup(backup, 'replace')
  expect((await settingsRepo.get())?.templates).toEqual([updated])
  expect((await assessmentsRepo.get(id))?.focus).toEqual(focus)
})

it('round trips recordings, merges once and removes media with the patient', async () => {
  const { movementsRepo } = await import('./movements')
  const patient = await patientsRepo.create(patientInput())
  await movementsRepo.save({
    patientId: patient.id,
    side: 'L',
    width: 800,
    height: 600,
    model: 'test',
    media: bytesBlob([1, 2, 3], 'video/x-motion-jpeg'),
    frames: [
      { ms: 0, endByte: 1, pose: null },
      { ms: 90, endByte: 3, pose: null },
    ],
  })
  const backup = await readBackup((await createBackup()).blob)
  await deleteAllData()
  await importBackup(backup, 'replace')
  expect((await importBackup(backup, 'merge')).skipped.movements).toBe(1)
  const visits = await movementsRepo.list(patient.id)
  expect(await blobBytes(visits[0]!.media)).toEqual([1, 2, 3])
  await patientsRepo.remove(patient.id)
  expect(await movementsRepo.list(patient.id)).toEqual([])
})
