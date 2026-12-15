import { db } from './db'
import { guardStorage } from './errors'
import { nowIso } from './ids'
import { SETTINGS_ID, type ClinicDetails, type Settings } from './types'

type SettingsPatch = Partial<Omit<Settings, 'id' | 'updatedAt'>>

async function update(patch: SettingsPatch): Promise<Settings> {
  return guardStorage(() =>
    db.transaction('rw', db.settings, async () => {
      const next: Settings = {
        ...(await db.settings.get(SETTINGS_ID)),
        ...patch,
        id: SETTINGS_ID,
        updatedAt: nowIso(),
      }
      await db.settings.put(next)
      return next
    }),
  )
}

export const settingsRepo = {
  get: (): Promise<Settings | undefined> => db.settings.get(SETTINGS_ID),

  /** Clinic details for report headers. Pass `logo: undefined` to remove the logo. */
  saveClinic: (details: ClinicDetails) => update(details),

  /** First run done, whether the clinic filled in details or skipped. */
  completeSetup: (details: ClinicDetails = {}) => update({ ...details, setupDoneAt: nowIso() }),

  saveTemplates: (templates: Settings['templates']) => update({ templates }),

  recordPersistRequest: () => update({ persistRequestedAt: nowIso() }),

  recordBackup: (at: string = nowIso()) => update({ lastBackupAt: at }),

  dismissBackupReminder: (at: string = nowIso()) => update({ backupReminderDismissedAt: at }),
}
