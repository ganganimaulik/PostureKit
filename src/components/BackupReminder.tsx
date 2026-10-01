import { HardDriveDownload, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { settingsRepo, shouldShowBackupReminder, userMessage, type Settings } from '@/data'
import { backUpNow } from '@/lib/backup'

/**
 * "Your data is stored in this browser only. Export a backup regularly." (docs/SPEC.md §4).
 * Dismissing it snoozes it for 7 days.
 */
export function BackupReminder({ settings }: { settings: Settings | null | undefined }) {
  const [busy, setBusy] = useState(false)
  if (!shouldShowBackupReminder(settings)) return null

  const backUp = async () => {
    setBusy(true)
    try {
      await backUpNow()
      toast.success('Backup downloaded.')
    } catch (error) {
      toast.error(userMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Alert className="mb-4 flex flex-wrap items-center gap-3">
      <HardDriveDownload aria-hidden />
      <AlertDescription className="min-w-48 flex-1 text-foreground">
        Your data is stored in this browser only. Export a backup regularly.
      </AlertDescription>
      <div className="flex items-center gap-1">
        <Button size="sm" variant="outline" onClick={backUp} disabled={busy}>
          {busy && <Spinner />}
          Back up now
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Dismiss backup reminder"
          onClick={() => void settingsRepo.dismissBackupReminder()}
        >
          <X aria-hidden />
        </Button>
      </div>
    </Alert>
  )
}
