// Browser storage status (docs/SPEC.md §4): usage, quota and whether storage is persistent.
// navigator.storage is missing in insecure contexts and some older browsers.

export interface StorageStatus {
  /** Bytes used by this site, if the browser reports it. */
  usage?: number
  quota?: number
  /** null when the browser can't tell. */
  persisted: boolean | null
}

const storageManager = (): StorageManager | undefined =>
  typeof navigator === 'undefined' ? undefined : navigator.storage

export async function getStorageStatus(): Promise<StorageStatus> {
  const storage = storageManager()
  if (!storage) return { persisted: null }
  const [estimate, persisted] = await Promise.all([
    storage.estimate?.().catch(() => undefined),
    storage.persisted?.().catch(() => null),
  ])
  return { usage: estimate?.usage, quota: estimate?.quota, persisted: persisted ?? null }
}

/** Share of the quota at which the app warns, before writes start failing (docs/SPEC.md §4). */
export const NEARLY_FULL = 0.9

export const isNearlyFull = ({ usage, quota }: StorageStatus): boolean =>
  usage !== undefined && quota !== undefined && quota > 0 && usage / quota >= NEARLY_FULL

/** Asks the browser to keep this site's data. Resolves false if refused or unsupported. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (await storageManager()?.persist?.()) ?? false
  } catch {
    return false
  }
}
