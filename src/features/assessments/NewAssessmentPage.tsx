import { useNavigate, useSearchParams } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { PageLoading } from '@/components/PageLoading'
import { assessmentsRepo, useSettings } from '@/data'
import { todayIsoDate } from '@/lib/format'
import { SetupForm } from './SetupForm'

/** /assessments/new?patientId=…: step 1 for a new draft. */
export function NewAssessmentPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const settings = useSettings()
  if (settings === undefined) return <PageLoading />

  return (
    <>
      <PageHeader
        title="New assessment"
        description="Choose the patient and protocol. Drafts are saved, so you can finish later."
      />
      <SetupForm
        defaultValues={{
          patientId: params.get('patientId') ?? '',
          protocol: 'combined',
          assessedAt: todayIsoDate(),
          clinicianName: settings?.defaultClinicianName ?? '',
          complaint: '',
        }}
        protocolLocked={false}
        submitLabel="Continue to capture"
        onSubmit={async (values) => {
          const assessment = await assessmentsRepo.create(values)
          navigate(`/assessments/${assessment.id}/capture`, { replace: true })
        }}
      />
    </>
  )
}
