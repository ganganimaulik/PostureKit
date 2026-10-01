import { settingsRepo } from '@/data'
import { downloadBlob } from './download'

/** Downloads a backup now and records it. Loads the backup code (fflate, zod) on demand. */
export async function backUpNow(): Promise<{ filename: string }> {
  const { createBackup } = await import('@/data/backup')
  const { blob, filename } = await createBackup()
  downloadBlob(blob, filename)
  await settingsRepo.recordBackup()
  return { filename }
}
