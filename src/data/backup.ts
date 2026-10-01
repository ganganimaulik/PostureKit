// Backup export and import (docs/SPEC.md §4). A backup is posturekit-backup-YYYY-MM-DD.zip:
//   manifest.json   app, schemaVersion, exportedAt, counts
//   data.json       every table; each Blob field is replaced by a { file, type } reference
//   images/<id>.jpg, reports/<id>.pdf, logo.<ext>
// Import validates the manifest, upgrades older schema versions, rejects newer ones, then
// replaces everything or merges (skipping IDs that already exist).
//
// Import this module from '@/data/backup' (not '@/data') so fflate and zod stay out of the
// initial bundle.

import { strFromU8, strToU8, unzipSync, zipSync, type Unzipped, type Zippable } from 'fflate'
import { z } from 'zod'
import { PROTOCOLS } from '@/core'
import { allTables, db, SCHEMA_VERSION } from './db'
import { BackupError, guardStorage } from './errors'
import { nextCodeAfter } from './patients'
import {
  SETTINGS_ID,
  type Assessment,
  type AssessmentView,
  type Patient,
  type Report,
  type Settings,
  type StoredImage,
  type StoredReferenceRange,
} from './types'

export const BACKUP_APP = 'PostureKit'

export const TABLE_NAMES = [
  'settings',
  'patients',
  'assessments',
  'views',
  'images',
  'referenceRanges',
  'reports',
] as const

export type TableName = (typeof TABLE_NAMES)[number]
export type BackupCounts = Record<TableName, number>

export interface BackupManifest {
  app: typeof BACKUP_APP
  schemaVersion: number
  exportedAt: string
  counts: BackupCounts
}

/** Every row as stored, Blobs included. */
export interface BackupRows {
  settings: Settings[]
  patients: Patient[]
  assessments: Assessment[]
  views: AssessmentView[]
  images: StoredImage[]
  referenceRanges: StoredReferenceRange[]
  reports: Report[]
}

export interface BackupContents {
  manifest: BackupManifest
  rows: BackupRows
  counts: BackupCounts
}

export type ImportMode = 'replace' | 'merge'

export interface ImportSummary {
  mode: ImportMode
  added: BackupCounts
  skipped: BackupCounts
  /** Merge only: patients whose code was already in use got the next free code. */
  renamedCodes: { from: string; to: string }[]
}

const NOT_A_BACKUP = "This file isn't a PostureKit backup."
const DAMAGED = 'This backup file is incomplete or damaged.'
const NEWER =
  'This backup was made by a newer version of PostureKit. Update the app, then import it again.'

const countRows = (rows: BackupRows): BackupCounts =>
  Object.fromEntries(TABLE_NAMES.map((name) => [name, rows[name].length])) as BackupCounts

const zeroCounts = (): BackupCounts =>
  Object.fromEntries(TABLE_NAMES.map((name) => [name, 0])) as BackupCounts

const EXTENSIONS: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
}

/** posturekit-backup-YYYY-MM-DD.zip, using the local date. */
export function backupFilename(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `posturekit-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.zip`
}

// ---------------------------------------------------------------------------------------------
// Export

async function readAllRows(): Promise<BackupRows> {
  // One read transaction, so the backup is a consistent snapshot. Blobs are converted to bytes
  // afterwards: awaiting non-IndexedDB work inside a Dexie transaction would end it.
  return db.transaction('r', [...allTables()], async () => ({
    settings: await db.settings.toArray(),
    patients: await db.patients.toArray(),
    assessments: await db.assessments.toArray(),
    views: await db.views.toArray(),
    images: await db.images.toArray(),
    referenceRanges: await db.referenceRanges.toArray(),
    reports: await db.reports.toArray(),
  }))
}

export async function createBackup(
  now: Date = new Date(),
): Promise<{ blob: Blob; filename: string; counts: BackupCounts }> {
  const rows = await readAllRows()
  const exportedAt = now.toISOString()
  const files: Zippable = {}
  const store = async (path: string, blob: Blob): Promise<FileRef> => {
    // Images and PDFs are already compressed: store them as-is.
    files[path] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }]
    return { file: path, type: blob.type }
  }
  const ext = (blob: Blob, fallback: string) => EXTENSIONS[blob.type] ?? fallback

  const data: DataJson = {
    // The file itself is a backup of this data, so a restore reports it as the last backup.
    settings: await Promise.all(
      rows.settings.map(async ({ logo, ...rest }) => {
        const settings = { ...rest, lastBackupAt: exportedAt }
        return logo
          ? { ...settings, logo: await store(`logo.${ext(logo, 'png')}`, logo) }
          : settings
      }),
    ),
    patients: rows.patients,
    assessments: rows.assessments,
    views: rows.views,
    images: await Promise.all(
      rows.images.map(async ({ blob, ...rest }) => ({
        ...rest,
        blob: await store(`images/${rest.id}.${ext(blob, 'jpg')}`, blob),
      })),
    ),
    referenceRanges: rows.referenceRanges,
    reports: await Promise.all(
      rows.reports.map(async ({ pdf, ...rest }) => ({
        ...rest,
        pdf: await store(`reports/${rest.id}.pdf`, pdf),
      })),
    ),
  }

  const counts = countRows(rows)
  const manifest: BackupManifest = {
    app: BACKUP_APP,
    schemaVersion: SCHEMA_VERSION,
    exportedAt,
    counts,
  }
  files['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2))
  files['data.json'] = strToU8(JSON.stringify(data))
  const zipped = zipSync(files, { level: 6 })
  return {
    blob: new Blob([zipped], { type: 'application/zip' }),
    filename: backupFilename(now),
    counts,
  }
}

// ---------------------------------------------------------------------------------------------
// data.json format

interface FileRef {
  file: string
  type: string
}

interface DataJson {
  settings: (Omit<Settings, 'logo'> & { logo?: FileRef })[]
  patients: Patient[]
  assessments: Assessment[]
  views: AssessmentView[]
  images: (Omit<StoredImage, 'blob'> & { blob: FileRef })[]
  referenceRanges: StoredReferenceRange[]
  reports: (Omit<Report, 'pdf'> & { pdf: FileRef })[]
}

const VIEW_IDS = [...PROTOCOLS.standing.views, ...PROTOCOLS.sitting.views] as [string, ...string[]]
const id = z.string().min(1)
const timestamp = z.string().min(1)
const fileRef = z.object({ file: z.string().min(1), type: z.string() })

const countsSchema = z.object(
  Object.fromEntries(TABLE_NAMES.map((name) => [name, z.number().int().nonnegative()])) as Record<
    TableName,
    z.ZodNumber
  >,
)

const manifestSchema = z.object({
  app: z.literal(BACKUP_APP),
  schemaVersion: z.number().int().positive(),
  exportedAt: timestamp,
  counts: countsSchema,
})

/** Structure checks for the current schema version; extra fields pass through. */
const dataSchema = z.object({
  settings: z.array(z.looseObject({ id: z.literal(SETTINGS_ID), logo: fileRef.optional() })),
  patients: z.array(
    z.looseObject({
      id,
      patientCode: id,
      fullName: z.string(),
      sex: z.enum(['male', 'female', 'other', 'unspecified']),
      createdAt: timestamp,
      updatedAt: timestamp,
    }),
  ),
  assessments: z.array(
    z.looseObject({
      id,
      patientId: id,
      protocol: z.enum(['standing', 'sitting']),
      status: z.enum(['draft', 'finalized']),
      assessedAt: timestamp,
      createdAt: timestamp,
      updatedAt: timestamp,
    }),
  ),
  views: z.array(
    z.looseObject({
      id,
      assessmentId: id,
      view: z.enum(VIEW_IDS),
      landmarks: z.array(z.looseObject({ id: z.string(), x: z.number(), y: z.number() })),
      calibration: z.looseObject({ rollCorrectionDeg: z.number() }),
      completed: z.boolean(),
    }),
  ),
  images: z.array(z.looseObject({ id, createdAt: timestamp, blob: fileRef })),
  referenceRanges: z.array(
    z.looseObject({ measurementId: id, sex: z.enum(['any', 'male', 'female']) }),
  ),
  reports: z.array(z.looseObject({ id, assessmentId: id, createdAt: timestamp, pdf: fileRef })),
})

/** Turns data.json from schema version n into n + 1. */
export type BackupMigration = (data: unknown) => unknown

/** None yet: version 1 is the first schema. Add one per new db.version(). */
export const BACKUP_MIGRATIONS: Readonly<Record<number, BackupMigration>> = {}

export function upgradeBackupData(
  data: unknown,
  fromVersion: number,
  migrations: Readonly<Record<number, BackupMigration>> = BACKUP_MIGRATIONS,
  toVersion: number = SCHEMA_VERSION,
): unknown {
  let current = data
  for (let version = fromVersion; version < toVersion; version++) {
    const migrate = migrations[version]
    if (!migrate) throw new BackupError(`Backups from schema version ${version} can't be upgraded.`)
    current = migrate(current)
  }
  return current
}

// ---------------------------------------------------------------------------------------------
// Import

function readJson(entries: Unzipped, path: string): unknown {
  const bytes = entries[path]
  if (!bytes) throw new BackupError(path === 'manifest.json' ? NOT_A_BACKUP : DAMAGED)
  try {
    return JSON.parse(strFromU8(bytes))
  } catch {
    throw new BackupError(DAMAGED)
  }
}

/** Opens and validates a backup file without touching the database. */
export async function readBackup(file: Blob): Promise<BackupContents> {
  let entries: Unzipped
  try {
    entries = unzipSync(new Uint8Array(await file.arrayBuffer()))
  } catch {
    throw new BackupError(NOT_A_BACKUP)
  }

  const manifestResult = manifestSchema.safeParse(readJson(entries, 'manifest.json'))
  if (!manifestResult.success) throw new BackupError(NOT_A_BACKUP)
  const manifest = manifestResult.data as BackupManifest
  if (manifest.schemaVersion > SCHEMA_VERSION) throw new BackupError(NEWER)

  const dataResult = dataSchema.safeParse(
    upgradeBackupData(readJson(entries, 'data.json'), manifest.schemaVersion),
  )
  if (!dataResult.success) throw new BackupError(DAMAGED)
  const data = dataResult.data as unknown as DataJson

  const blob = (ref: FileRef): Blob => {
    const bytes = entries[ref.file]
    if (!bytes) throw new BackupError(DAMAGED)
    return new Blob([bytes], { type: ref.type })
  }

  const rows: BackupRows = {
    settings: data.settings.map(({ logo, ...rest }) =>
      logo ? { ...rest, logo: blob(logo) } : rest,
    ),
    patients: data.patients,
    assessments: data.assessments,
    views: data.views,
    images: data.images.map((row) => ({ ...row, blob: blob(row.blob) })),
    referenceRanges: data.referenceRanges,
    reports: data.reports.map((row) => ({ ...row, pdf: blob(row.pdf) })),
  }

  const counts = countRows(rows)
  if (TABLE_NAMES.some((name) => counts[name] !== manifest.counts[name])) {
    throw new BackupError(DAMAGED)
  }
  return { manifest, rows, counts }
}

async function replaceAll(rows: BackupRows): Promise<ImportSummary> {
  await Promise.all(allTables().map((table) => table.clear()))
  await db.settings.bulkAdd(rows.settings)
  await db.patients.bulkAdd(rows.patients)
  await db.assessments.bulkAdd(rows.assessments)
  await db.views.bulkAdd(rows.views)
  await db.images.bulkAdd(rows.images)
  await db.referenceRanges.bulkAdd(rows.referenceRanges)
  await db.reports.bulkAdd(rows.reports)
  return { mode: 'replace', added: countRows(rows), skipped: zeroCounts(), renamedCodes: [] }
}

async function mergeAll(rows: BackupRows): Promise<ImportSummary> {
  const added = zeroCounts()
  const skipped = zeroCounts()
  const renamedCodes: ImportSummary['renamedCodes'] = []

  /** Keeps rows whose key isn't in `existing`, counting both. */
  const keep = <T>(name: TableName, items: T[], isExisting: (item: T) => boolean): T[] => {
    const fresh = items.filter((item) => !isExisting(item))
    added[name] = fresh.length
    skipped[name] = items.length - fresh.length
    return fresh
  }
  /** The subset of `keys` that `lookup` finds in the database. */
  const has = async (keys: string[], lookup: (keys: string[]) => Promise<unknown[]>) => {
    const found = await lookup(keys)
    return new Set(keys.filter((_, i) => found[i] !== undefined))
  }

  // Settings: keep the current clinic settings if there are any.
  const settingsExist = (await db.settings.get(SETTINGS_ID)) !== undefined
  await db.settings.bulkAdd(keep('settings', rows.settings, () => settingsExist))

  // Patients: skip existing IDs; give clashing codes the next free code.
  const patientIds = await has(
    rows.patients.map((p) => p.id),
    (k) => db.patients.bulkGet(k),
  )
  const codes = new Set((await db.patients.orderBy('patientCode').keys()).map(String))
  const patients = keep('patients', rows.patients, (p) => patientIds.has(p.id)).map((patient) => {
    if (!codes.has(patient.patientCode)) {
      codes.add(patient.patientCode)
      return patient
    }
    const code = nextCodeAfter(codes)
    codes.add(code)
    renamedCodes.push({ from: patient.patientCode, to: code })
    return { ...patient, patientCode: code }
  })
  await db.patients.bulkAdd(patients)

  const assessmentIds = await has(
    rows.assessments.map((a) => a.id),
    (k) => db.assessments.bulkGet(k),
  )
  await db.assessments.bulkAdd(
    keep('assessments', rows.assessments, (a) => assessmentIds.has(a.id)),
  )

  // Views: skip existing IDs, and views for an assessment that already has that view.
  const viewIds = await has(
    rows.views.map((v) => v.id),
    (k) => db.views.bulkGet(k),
  )
  const viewSlots = new Set(
    (
      await db.views
        .where('[assessmentId+view]')
        .anyOf(rows.views.map((v) => [v.assessmentId, v.view]))
        .toArray()
    ).map((v) => `${v.assessmentId}|${v.view}`),
  )
  await db.views.bulkAdd(
    keep(
      'views',
      rows.views,
      (v) => viewIds.has(v.id) || viewSlots.has(`${v.assessmentId}|${v.view}`),
    ),
  )

  const imageIds = await has(
    rows.images.map((i) => i.id),
    (k) => db.images.bulkGet(k),
  )
  await db.images.bulkAdd(keep('images', rows.images, (i) => imageIds.has(i.id)))

  const rangeKeys = new Set(
    (
      await db.referenceRanges.bulkGet(
        rows.referenceRanges.map((r): [string, StoredReferenceRange['sex']] => [
          r.measurementId,
          r.sex,
        ]),
      )
    ).flatMap((r) => (r ? [`${r.measurementId}|${r.sex}`] : [])),
  )
  await db.referenceRanges.bulkAdd(
    keep('referenceRanges', rows.referenceRanges, (r) =>
      rangeKeys.has(`${r.measurementId}|${r.sex}`),
    ),
  )

  const reportIds = await has(
    rows.reports.map((r) => r.id),
    (k) => db.reports.bulkGet(k),
  )
  await db.reports.bulkAdd(keep('reports', rows.reports, (r) => reportIds.has(r.id)))

  return { mode: 'merge', added, skipped, renamedCodes }
}

/** Writes a validated backup in one transaction. */
export async function importBackup(
  contents: BackupContents,
  mode: ImportMode,
): Promise<ImportSummary> {
  return guardStorage(() =>
    db.transaction('rw', [...allTables()], () =>
      mode === 'replace' ? replaceAll(contents.rows) : mergeAll(contents.rows),
    ),
  )
}
