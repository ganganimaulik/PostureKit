import { allTables, db } from './db'

/** Settings → Data → Delete all data. Clears every table; the app returns to first run. */
export async function deleteAllData(): Promise<void> {
  await db.transaction('rw', [...allTables()], () =>
    Promise.all(allTables().map((table) => table.clear())),
  )
}
