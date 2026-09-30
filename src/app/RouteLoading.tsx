import { LoaderCircle } from 'lucide-react'

/** Shown while a lazy route chunk loads on first page load (e.g. reopening a draft by URL). */
export function RouteLoading() {
  return (
    // <output> has the implicit ARIA role "status".
    <output className="flex min-h-svh items-center justify-center text-muted-foreground">
      <LoaderCircle className="size-6 animate-spin" aria-hidden />
      <span className="sr-only">Loading…</span>
    </output>
  )
}
