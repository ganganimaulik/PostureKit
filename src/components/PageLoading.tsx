import { Spinner } from '@/components/ui/spinner'

/** Inline loading state for a page whose data is still being read. */
export function PageLoading({ label = 'Loading…' }: { label?: string }) {
  return (
    <output className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
      <Spinner aria-hidden />
      {label}
    </output>
  )
}
