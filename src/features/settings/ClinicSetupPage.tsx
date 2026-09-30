import { PersonStanding } from 'lucide-react'
import { Link } from 'react-router'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { APP_NAME } from '@/config'

/** First-run clinic setup (docs/SPEC.md §5.1). Full screen, outside the app shell. */
export function ClinicSetupPage() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/40 p-4">
      <title>{`Set up your clinic · ${APP_NAME}`}</title>
      <Card className="w-full max-w-md">
        <CardHeader>
          <PersonStanding className="mb-2 size-8" aria-hidden />
          <CardTitle>
            <h1 className="text-xl">Set up your clinic</h1>
          </CardTitle>
          <CardDescription>
            Your clinic's name, logo and contact details appear on report headers. You can change
            them later in Settings.
          </CardDescription>
        </CardHeader>
        <CardFooter className="justify-end">
          <Link to="/" className={buttonVariants({ variant: 'outline' })}>
            Skip for now
          </Link>
        </CardFooter>
      </Card>
    </main>
  )
}
