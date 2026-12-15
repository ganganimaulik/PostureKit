// The Dexie schema (docs/SPEC.md §4). Only src/data imports this module (oxlint enforces it);
// features go through the repositories.
//
// Schema changes add a new db.version(n) with an upgrade(); never edit an existing version.
// Bump SCHEMA_VERSION with it so backups record the version they were made with.

import Dexie, { type EntityTable, type Table } from 'dexie'
import type { Movement } from './movements'
import type { RangeSex } from '@/core'
import type {
  Assessment,
  AssessmentView,
  Patient,
  Report,
  Settings,
  StoredImage,
  StoredReferenceRange,
} from './types'

export const DB_NAME = 'posturekit'
export const SCHEMA_VERSION = 2

export type PostureKitDB = Dexie & {
  settings: EntityTable<Settings, 'id'>
  patients: EntityTable<Patient, 'id'>
  assessments: EntityTable<Assessment, 'id'>
  views: EntityTable<AssessmentView, 'id'>
  images: EntityTable<StoredImage, 'id'>
  referenceRanges: Table<StoredReferenceRange, [string, RangeSex]>
  movements: EntityTable<Movement, 'id'>
  reports: EntityTable<Report, 'id'>
}

export const db = new Dexie(DB_NAME) as PostureKitDB

db.version(1).stores({
  settings: 'id', // one row, id 'app'
  patients: 'id, &patientCode, fullName, updatedAt',
  assessments: 'id, patientId, status, assessedAt',
  views: 'id, assessmentId, &[assessmentId+view]',
  images: 'id', // { id, blob, createdAt }: blobs kept out of listed tables
  referenceRanges: '[measurementId+sex]',
  reports: 'id, assessmentId, createdAt', // PDF stored as a Blob
})

db.version(2).stores({ movements: 'id, patientId' })

/** Every table, for whole-database operations (backup, delete all). */
export const allTables = () =>
  [
    db.settings,
    db.patients,
    db.assessments,
    db.views,
    db.images,
    db.referenceRanges,
    db.reports,
    db.movements,
  ] as const
