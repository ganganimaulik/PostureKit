import { PersonStanding } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { PageLoading } from '@/components/PageLoading'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import { APP_NAME } from '@/config'
import {
  requestPersistentStorage,
  settingsRepo,
  userMessage,
  useSettings,
  type ClinicDetails,
} from '@/data'
import { ClinicForm } from './ClinicForm'

/**
 * First run (docs/SPEC.md §5.1): clinic details for report headers. Skippable; editable later
 * in Settings. Finishing or skipping also asks the browser to keep this site's data
 * (navigator.storage.persist(), on a user gesture so browsers are more likely to grant it).
 */
export function ClinicSetupPage() {
  const navigate = useNavigate()
  const settings = useSettings()
  const [skipping, setSkipping] = useState(false)

  const finish = async (details?: ClinicDetails) => {
    void requestPersistentStorage().then(() => settingsRepo.recordPersistRequest())
    await settingsRepo.completeSetup(details)
    navigate('/', { replace: true })
  }

  const skip = async () => {
    setSkipping(true)
    try {
      await finish()
    } catch (error) {
      toast.error(userMessage(error))
      setSkipping(false)
    }
  }

  return (
    <main className="flex min-h-svh items-start justify-center bg-muted/40 p-4 sm:items-center">
      <title>{`Set up your clinic · ${APP_NAME}`}</title>
      <Card className="w-full max-w-2xl">
        <CardHeader>
          <PersonStanding className="mb-2 size-8" aria-hidden />
          <CardTitle>
            <h1 className="text-xl">Set up your clinic</h1>
          </CardTitle>
          <CardDescription>
            Your clinic&apos;s name, logo and contact details appear on report headers. You can
            change them later in Settings.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {settings === undefined ? (
            <PageLoading />
          ) : (
            <ClinicForm
              settings={settings}
              submitLabel="Save and continue"
              showReportFooter={false}
              onSubmit={finish}
              secondaryActions={
                <Button type="button" variant="ghost" onClick={skip} disabled={skipping}>
                  {skipping && <Spinner />}
                  Skip for now
                </Button>
              }
            />
          )}
        </CardContent>
      </Card>
    </main>
  )
}
