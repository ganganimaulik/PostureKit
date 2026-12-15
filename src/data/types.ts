// Stored row types (docs/SPEC.md §4). IDs come from crypto.randomUUID(), timestamps are ISO
// strings, and binary data is stored as Blobs (never base64).

import type {
  Focus,
  Landmark,
  Protocol,
  RangeSex,
  RangeValues,
  ReferenceRange,
  SecondaryValue,
  Sex,
  Status,
  ViewCalibration,
  ViewId,
} from '@/core'

export const SETTINGS_ID = 'app'

export interface ClinicDetails {
  clinicName?: string
  logo?: Blob
  address?: string
  phone?: string
  email?: string
  website?: string
  reportFooter?: string
  defaultClinicianName?: string
}

/** The single settings row (id 'app'). */
export interface Settings extends ClinicDetails {
  id: typeof SETTINGS_ID
  templates?: Focus[]
  lastBackupAt?: string
  /** First-run clinic setup was completed or skipped. */
  setupDoneAt?: string
  /** navigator.storage.persist() was requested (first launch). */
  persistRequestedAt?: string
  /** The backup reminder was dismissed; it stays hidden for 7 days. */
  backupReminderDismissedAt?: string
  updatedAt?: string
}

export interface Patient {
  id: string
  /** Unique, stored trimmed and upper-case. */
  patientCode: string
  fullName: string
  /** YYYY-MM-DD */
  dob?: string
  sex: Sex
  heightCm?: number
  phone?: string
  email?: string
  notes?: string
  createdAt: string
  updatedAt: string
}

export type PatientInput = Omit<Patient, 'id' | 'createdAt' | 'updatedAt'>

export type AssessmentStatus = 'draft' | 'finalized'

/** One result key in the finalize snapshot: value, status and the range that was used. */
export interface ResultSnapshot {
  value: number | null
  status: Status
  range: (RangeValues & { sex: RangeSex; origin: 'clinic' | 'default' }) | null
  secondary?: SecondaryValue
}

export interface Assessment {
  id: string
  patientId: string
  protocol: Protocol
  focus?: Focus
  status: AssessmentStatus
  assessedAt: string
  clinicianName?: string
  complaint?: string
  notes?: string
  observations?: string
  /** Snapshot at finalize, keyed by result key. */
  results?: Record<string, ResultSnapshot>
  algorithmVersion?: string
  finalizedAt?: string
  createdAt: string
  updatedAt: string
}

/** A post-capture check result kept with the view so it still shows after a reload. */
export interface StoredCaptureWarning {
  code: string
  message: string
}

export interface AssessmentView {
  id: string
  assessmentId: string
  view: ViewId
  imageId?: string
  width?: number
  height?: number
  landmarks: Landmark[]
  calibration: ViewCalibration
  poseModel?: string
  /** Post-capture check warnings for the current photo (empty = it passed). */
  captureWarnings?: StoredCaptureWarning[]
  excludedReason?: string
  completed: boolean
}

/** Image blobs live in their own table so listing views stays fast. */
export interface StoredImage {
  id: string
  blob: Blob
  createdAt: string
}

export type StoredReferenceRange = ReferenceRange

export interface Report {
  id: string
  assessmentId: string
  compareAssessmentId?: string
  pdf: Blob
  createdAt: string
}
