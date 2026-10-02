import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { useUpdate } from '@/app/pwa-state'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'

/** docs/SPEC.md §11: "update available" prompt. Saved work is in IndexedDB, so a reload is safe. */
export function UpdateBanner() {
  const update = useUpdate()
  const [busy, setBusy] = useState(false)
  if (!update) return null
  return (
    <Alert className="mb-4 flex flex-wrap items-center gap-3">
      <RefreshCw aria-hidden />
      <AlertDescription className="min-w-48 flex-1 text-foreground">
        A new version of PostureKit is ready. Reload to use it; your saved work stays.
      </AlertDescription>
      <Button
        size="sm"
        disabled={busy}
        onClick={() => {
          setBusy(true)
          void update()
        }}
      >
        {busy && <Spinner />}
        Reload
      </Button>
    </Alert>
  )
}
