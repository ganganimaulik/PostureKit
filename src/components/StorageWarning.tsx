import { HardDrive } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { buttonVariants } from '@/components/ui/button'
import { getStorageStatus, isNearlyFull, type StorageStatus } from '@/data'
import { formatBytes } from '@/lib/format'

const RECHECK_MS = 5 * 60 * 1000

/**
 * docs/SPEC.md §4: warns while there is still room, before the browser refuses to store more
 * (QuotaExceededError). Checked on load, when the app comes back into view and every 5 minutes.
 */
export function StorageWarning() {
  const [status, setStatus] = useState<StorageStatus | null>(null)
  useEffect(() => {
    let active = true
    const check = () => {
      void getStorageStatus().then((next) => {
        if (active) setStatus(next)
      })
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') check()
    }
    check()
    const timer = setInterval(check, RECHECK_MS)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  if (!status || !isNearlyFull(status)) return null
  return (
    <Alert variant="destructive" className="mb-4 flex flex-wrap items-center gap-3">
      <HardDrive aria-hidden />
      <AlertDescription className="min-w-48 flex-1">
        Storage is almost full: {formatBytes(status.usage ?? 0)} of {formatBytes(status.quota ?? 0)}{' '}
        used. Export a backup, then delete old reports to free up space.
      </AlertDescription>
      <Link to="/settings/data" className={buttonVariants({ size: 'sm', variant: 'outline' })}>
        Manage data
      </Link>
    </Alert>
  )
}
