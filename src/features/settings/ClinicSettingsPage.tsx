import { toast } from 'sonner'
import { PageLoading } from '@/components/PageLoading'
import { settingsRepo, useSettings } from '@/data'
import { ClinicForm } from './ClinicForm'

/** Settings → Clinic: report branding. */
export function ClinicSettingsPage() {
  const settings = useSettings()
  if (settings === undefined) return <PageLoading />
  return (
    <section aria-labelledby="clinic-heading">
      <h2 id="clinic-heading" className="mb-1 text-lg font-semibold">
        Clinic
      </h2>
      <p className="mb-6 text-sm text-muted-foreground">
        These details appear at the top of every report.
      </p>
      <ClinicForm
        settings={settings}
        submitLabel="Save changes"
        onSubmit={async (details) => {
          await settingsRepo.saveClinic(details)
          toast.success('Clinic details saved.')
        }}
      />
    </section>
  )
}
