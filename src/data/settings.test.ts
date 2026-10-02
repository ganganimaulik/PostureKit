import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from './db'
import {
  BackupError,
  DuplicatePatientCodeError,
  guardStorage,
  isQuotaError,
  isStorageUnavailable,
  StorageFullError,
  STORAGE_FULL_MESSAGE,
  STORAGE_UNAVAILABLE_MESSAGE,
  userMessage,
} from './errors'
import { deleteAllData } from './maintenance'
import { patientsRepo } from './patients'
import { shouldShowBackupReminder } from './reminder'
import { settingsRepo } from './settings'
import { getStorageStatus, requestPersistentStorage } from './storage'
import { blobBytes, bytesBlob, clearDatabase, patientInput, seedAssessment } from './test-helpers'

beforeEach(clearDatabase)

describe('settingsRepo', () => {
  it('has no settings before first run, then merges each update into one row', async () => {
    expect(await settingsRepo.get()).toBeUndefined()
    await settingsRepo.completeSetup({ clinicName: 'Spine Care', phone: '+91 98765 43210' })
    await settingsRepo.saveClinic({ address: 'MG Road, Pune' })
    const settings = await settingsRepo.get()
    expect(settings).toMatchObject({
      id: 'app',
      clinicName: 'Spine Care',
      phone: '+91 98765 43210',
      address: 'MG Road, Pune',
    })
    expect(settings?.setupDoneAt).toBeDefined()
    expect(settings?.updatedAt).toBeDefined()
    expect(await db.settings.count()).toBe(1)
  })

  it('stores the logo as a Blob and can remove it', async () => {
    await settingsRepo.saveClinic({ logo: bytesBlob([137, 80, 78, 71], 'image/png') })
    const logo = (await settingsRepo.get())?.logo
    expect(logo?.type).toBe('image/png')
    expect(await blobBytes(logo as Blob)).toEqual([137, 80, 78, 71])
    await settingsRepo.saveClinic({ logo: undefined })
    expect((await settingsRepo.get())?.logo).toBeUndefined()
  })

  it('records backups, reminder dismissal and the persistence request', async () => {
    await settingsRepo.recordBackup('2026-09-01T00:00:00.000Z')
    await settingsRepo.dismissBackupReminder('2026-09-02T00:00:00.000Z')
    await settingsRepo.recordPersistRequest()
    expect(await settingsRepo.get()).toMatchObject({
      lastBackupAt: '2026-09-01T00:00:00.000Z',
      backupReminderDismissedAt: '2026-09-02T00:00:00.000Z',
    })
    expect((await settingsRepo.get())?.persistRequestedAt).toBeDefined()
  })
})

describe('shouldShowBackupReminder', () => {
  const now = new Date('2026-10-01T12:00:00.000Z')
  const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString()

  it('shows when there is no backup from the last 7 days', () => {
    expect(shouldShowBackupReminder({}, now)).toBe(true)
    expect(shouldShowBackupReminder({ lastBackupAt: daysAgo(8) }, now)).toBe(true)
    expect(shouldShowBackupReminder({ lastBackupAt: daysAgo(6) }, now)).toBe(false)
    expect(shouldShowBackupReminder({ lastBackupAt: daysAgo(7) }, now)).toBe(false)
  })

  it('dismissing snoozes it for 7 days', () => {
    expect(shouldShowBackupReminder({ backupReminderDismissedAt: daysAgo(1) }, now)).toBe(false)
    expect(shouldShowBackupReminder({ backupReminderDismissedAt: daysAgo(8) }, now)).toBe(true)
    expect(
      shouldShowBackupReminder(
        { lastBackupAt: daysAgo(30), backupReminderDismissedAt: daysAgo(2) },
        now,
      ),
    ).toBe(false)
  })

  it('is hidden while settings are loading or missing', () => {
    expect(shouldShowBackupReminder(undefined, now)).toBe(false)
    expect(shouldShowBackupReminder(null, now)).toBe(false)
  })
})

describe('errors', () => {
  const quota = Object.assign(new Error('full'), { name: 'QuotaExceededError' })

  it('recognises quota errors, including ones Dexie wraps', () => {
    expect(isQuotaError(quota)).toBe(true)
    expect(isQuotaError({ name: 'AbortError', inner: quota })).toBe(true)
    expect(isQuotaError(new Error('other'))).toBe(false)
    expect(isQuotaError('QuotaExceededError')).toBe(false)
    expect(isQuotaError(null)).toBe(false)
  })

  it('guardStorage turns quota errors into StorageFullError and passes others through', async () => {
    await expect(guardStorage(() => Promise.reject(quota))).rejects.toThrow(StorageFullError)
    await expect(guardStorage(() => Promise.reject(new Error('nope')))).rejects.toThrow('nope')
    await expect(guardStorage(() => Promise.resolve(3))).resolves.toBe(3)
  })

  it('recognises a browser that blocks IndexedDB, including through Dexie', () => {
    const missing = Object.assign(new Error('IndexedDB API missing'), { name: 'MissingAPIError' })
    expect(isStorageUnavailable(missing)).toBe(true)
    expect(isStorageUnavailable({ name: 'OpenFailedError', inner: missing })).toBe(true)
    expect(isStorageUnavailable(quota)).toBe(false)
    expect(userMessage(missing)).toBe(STORAGE_UNAVAILABLE_MESSAGE)
  })

  it('gives user-facing messages', () => {
    expect(userMessage(new StorageFullError())).toBe(STORAGE_FULL_MESSAGE)
    expect(userMessage(quota)).toBe(STORAGE_FULL_MESSAGE)
    expect(userMessage(new DuplicatePatientCodeError('P-0001'))).toBe(
      'Patient code P-0001 is already used by another patient.',
    )
    expect(userMessage(new BackupError('Bad file.'))).toBe('Bad file.')
    expect(userMessage(new Error('internal detail'))).toBe(
      'Something went wrong. Please try again.',
    )
  })
})

describe('storage status', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reports usage, quota and persistence when the browser supports it', async () => {
    vi.stubGlobal('navigator', {
      storage: {
        estimate: () => Promise.resolve({ usage: 1024, quota: 4096 }),
        persisted: () => Promise.resolve(true),
        persist: () => Promise.resolve(true),
      },
    })
    expect(await getStorageStatus()).toEqual({ usage: 1024, quota: 4096, persisted: true })
    expect(await requestPersistentStorage()).toBe(true)
  })

  it('copes with a missing or failing StorageManager', async () => {
    vi.stubGlobal('navigator', {})
    expect(await getStorageStatus()).toEqual({ persisted: null })
    expect(await requestPersistentStorage()).toBe(false)

    vi.stubGlobal('navigator', {
      storage: {
        estimate: () => Promise.reject(new Error('x')),
        persisted: () => Promise.reject(new Error('x')),
        persist: () => Promise.reject(new Error('x')),
      },
    })
    expect(await getStorageStatus()).toEqual({
      usage: undefined,
      quota: undefined,
      persisted: null,
    })
    expect(await requestPersistentStorage()).toBe(false)
  })
})

describe('deleteAllData', () => {
  it('clears every table, settings included', async () => {
    await settingsRepo.completeSetup({ clinicName: 'Spine Care' })
    const patient = await patientsRepo.create(patientInput())
    await seedAssessment(patient.id, 'x')
    await db.referenceRanges.put({ measurementId: 'cva', sex: 'any', normalMin: 52 })
    await deleteAllData()
    for (const table of db.tables) expect(await table.count(), table.name).toBe(0)
  })
})
