import { TriangleAlert } from 'lucide-react'
import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { Button, buttonVariants } from '@/components/ui/button'
import { APP_NAME } from '@/config'
import { isStorageUnavailable, STORAGE_UNAVAILABLE_MESSAGE } from '@/data'

function describe(error: unknown): { title: string; detail: string } {
  if (isRouteErrorResponse(error)) {
    return error.status === 404
      ? { title: 'Page not found', detail: "This page doesn't exist." }
      : {
          title: `Error ${error.status}`,
          detail: error.statusText || 'The page could not be loaded.',
        }
  }
  if (isStorageUnavailable(error)) {
    return { title: 'Storage is blocked', detail: STORAGE_UNAVAILABLE_MESSAGE }
  }
  // A lazy route chunk that no longer exists after an app update fails to import.
  if (
    error instanceof TypeError &&
    /dynamically imported module|importing a module/i.test(error.message)
  ) {
    return {
      title: 'App updated',
      detail: 'A newer version of the app is available. Reload to continue.',
    }
  }
  return {
    title: 'Something went wrong',
    detail: error instanceof Error ? error.message : 'An unexpected error occurred.',
  }
}

/** Route error boundary. Your data is untouched: it lives in this browser's storage, not in the page. */
export function RouteError() {
  const error = useRouteError()
  const { title, detail } = describe(error)

  return (
    <div
      role="alert"
      className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-16 text-center"
    >
      <title>{`${title} · ${APP_NAME}`}</title>
      <TriangleAlert className="size-10 text-destructive" aria-hidden />
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">{detail}</p>
      <div className="flex gap-2">
        <Button onClick={() => window.location.reload()}>Reload</Button>
        <Link to="/" className={buttonVariants({ variant: 'outline' })}>
          Go to dashboard
        </Link>
      </div>
    </div>
  )
}
