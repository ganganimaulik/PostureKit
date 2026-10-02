// Data-layer errors and the user-facing messages for them (docs/SPEC.md §4, §11).

export const STORAGE_FULL_MESSAGE =
  'Storage is full. Export a backup, then delete old reports to free up space.'

/** The browser refused to store more data (QuotaExceededError). */
export class StorageFullError extends Error {
  override name = 'StorageFullError'
  constructor(options?: ErrorOptions) {
    super(STORAGE_FULL_MESSAGE, options)
  }
}

export class DuplicatePatientCodeError extends Error {
  override name = 'DuplicatePatientCodeError'
  readonly code: string
  constructor(code: string) {
    super(`Patient code ${code} is already used by another patient.`)
    this.code = code
  }
}

/** A change to a finalized assessment; it must be reopened first (docs/SPEC.md §4). */
export class FinalizedError extends Error {
  override name = 'FinalizedError'
  constructor() {
    super('This assessment is finalized. Reopen it to make changes.')
  }
}

/** A backup file that can't be imported; the message says why. */
export class BackupError extends Error {
  override name = 'BackupError'
}

const errorName = (error: unknown): string | undefined =>
  typeof error === 'object' && error !== null && 'name' in error && typeof error.name === 'string'
    ? error.name
    : undefined

/** True for a quota error, including one Dexie wraps in `inner` (e.g. an AbortError). */
export function isQuotaError(error: unknown): boolean {
  if (errorName(error) === 'QuotaExceededError') return true
  const inner =
    typeof error === 'object' && error !== null && 'inner' in error ? error.inner : undefined
  return inner !== undefined && isQuotaError(inner)
}

/** Runs a write and turns quota errors into StorageFullError. */
export async function guardStorage<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write()
  } catch (error) {
    if (isQuotaError(error)) throw new StorageFullError({ cause: error })
    throw error
  }
}

export const STORAGE_UNAVAILABLE_MESSAGE =
  "This browser isn't letting PostureKit store data, so nothing can be saved. Private windows and some privacy settings block it: open PostureKit in a normal window."

/** Names IndexedDB and Dexie use when the database can't be opened at all. */
const UNAVAILABLE = new Set([
  'MissingAPIError',
  'OpenFailedError',
  'InvalidStateError',
  'SecurityError',
])

/** True when the browser blocks IndexedDB (e.g. some private modes), including Dexie's wrapper. */
export function isStorageUnavailable(error: unknown): boolean {
  const name = errorName(error)
  if (name && UNAVAILABLE.has(name)) return true
  const inner =
    typeof error === 'object' && error !== null && 'inner' in error ? error.inner : undefined
  return inner !== undefined && isStorageUnavailable(inner)
}

/** A message for toasts: ours as-is, anything else generic. */
export function userMessage(error: unknown): string {
  if (
    error instanceof StorageFullError ||
    error instanceof DuplicatePatientCodeError ||
    error instanceof BackupError ||
    error instanceof FinalizedError
  ) {
    return error.message
  }
  if (isQuotaError(error)) return STORAGE_FULL_MESSAGE
  if (isStorageUnavailable(error)) return STORAGE_UNAVAILABLE_MESSAGE
  return 'Something went wrong. Please try again.'
}
