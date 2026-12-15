import { allTables, db } from './db'

// A restore can bring back an earlier snapshot under the same view and photo IDs.
const resets = new EventTarget()
export function onDataReset(listener: () => void): void {
  resets.addEventListener('reset', listener)
}

export function notifyDataReset(): void {
  resets.dispatchEvent(new Event('reset'))
}

/** Settings → Data → Delete all data. Clears every table; the app returns to first run. */
export async function deleteAllData(): Promise<void> {
  await db.transaction('rw', [...allTables()], () =>
    Promise.all(allTables().map((table) => table.clear())),
  )
  notifyDataReset()
}
