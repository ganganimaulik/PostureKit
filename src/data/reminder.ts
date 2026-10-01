// The backup reminder (docs/SPEC.md §4): "Your data is stored in this browser only. Export a
// backup regularly." Shown when there's no backup from the last 7 days. Dismissing it snoozes it
// for 7 days; it comes back if there is still no recent backup by then.

import type { Settings } from './types'

export const BACKUP_REMINDER_DAYS = 7

const DAY_MS = 24 * 60 * 60 * 1000

const olderThan = (iso: string | undefined, days: number, now: Date): boolean =>
  iso === undefined || now.getTime() - Date.parse(iso) > days * DAY_MS

export function shouldShowBackupReminder(
  settings: Pick<Settings, 'lastBackupAt' | 'backupReminderDismissedAt'> | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!settings) return false
  return (
    olderThan(settings.lastBackupAt, BACKUP_REMINDER_DAYS, now) &&
    olderThan(settings.backupReminderDismissedAt, BACKUP_REMINDER_DAYS, now)
  )
}
