import { redirect } from 'react-router'
import { settingsRepo } from '@/data'

/** The app shell needs first-run setup to be done (or skipped) first (docs/SPEC.md §5.1). */
export async function requireSetup() {
  const settings = await settingsRepo.get()
  if (!settings?.setupDoneAt) throw redirect('/setup')
  return null
}
