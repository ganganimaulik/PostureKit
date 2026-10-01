import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { NotFoundPage } from '@/app/NotFoundPage'
import { PageHeader } from '@/components/PageHeader'
import { PageLoading } from '@/components/PageLoading'
import { patientsRepo, useNextPatientCode, usePatient } from '@/data'
import { PatientForm } from './PatientForm'
import { patientFormValues } from './patient-schema'

/** /patients/new and /patients/:patientId/edit (lazy route: loads zod and react-hook-form). */
export function PatientFormPage() {
  const { patientId } = useParams()
  const navigate = useNavigate()
  const patient = usePatient(patientId)
  const liveNextCode = useNextPatientCode()
  // Keep the first code we're offered: the live value changes if another tab adds a patient,
  // and the form must not reset while someone is typing.
  const [nextCode, setNextCode] = useState<string>()
  if (nextCode === undefined && liveNextCode !== undefined) setNextCode(liveNextCode)

  if (patientId ? patient === undefined : nextCode === undefined) return <PageLoading />
  if (patientId && !patient) return <NotFoundPage />

  const existing = patient ?? null
  return (
    <>
      <PageHeader
        title={existing ? 'Edit patient' : 'New patient'}
        description={
          existing ? `${existing.fullName} · ${existing.patientCode}` : 'Only the name is required.'
        }
      />
      <PatientForm
        key={existing?.id ?? 'new'}
        defaultValues={patientFormValues(existing, nextCode ?? '')}
        submitLabel={existing ? 'Save changes' : 'Add patient'}
        onSubmit={async (input) => {
          const saved = existing
            ? await patientsRepo.update(existing.id, input)
            : await patientsRepo.create(input)
          toast.success(existing ? 'Changes saved.' : `Added ${saved.fullName}.`)
          navigate(`/patients/${saved.id}`, { replace: !existing })
        }}
        onCancel={() => navigate(existing ? `/patients/${existing.id}` : '/patients')}
      />
    </>
  )
}
