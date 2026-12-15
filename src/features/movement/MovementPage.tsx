import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Video } from 'lucide-react'
import { toast } from 'sonner'
import { NotFoundPage } from '@/app/NotFoundPage'
import { PageHeader } from '@/components/PageHeader'
import { PageLoading } from '@/components/PageLoading'
import { Button, buttonVariants } from '@/components/ui/button'
import { movementsRepo, useMovements, usePatient, userMessage } from '@/data'
import { visitLabel } from './analysis'
import { Recorder } from './Recorder'
import { Review } from './Review'

export function MovementPage() {
  const { patientId } = useParams()
  const patient = usePatient(patientId)
  if (patient === undefined) return <PageLoading />
  if (!patient) return <NotFoundPage />
  return <Workspace key={patient.id} patientId={patient.id} name={patient.fullName} />
}

function Workspace({ patientId, name }: { patientId: string; name: string }) {
  const visits = useMovements(patientId)
  const [selected, setSelected] = useState('')
  const [recording, setRecording] = useState(false)
  const current = visits?.find((v) => v.id === selected) ?? visits?.[0]
  async function remove() {
    if (!current || !window.confirm('Permanently delete this recording and its movement analysis?'))
      return
    try {
      await movementsRepo.remove(current.id)
    } catch (error) {
      toast.error(userMessage(error))
    }
  }
  const start = (
    <Button onClick={() => setRecording(true)}>
      <Video aria-hidden />
      Record squat
    </Button>
  )
  return (
    <>
      <PageHeader
        title="Dynamic movement analysis"
        description={name + ' · Side-view squat'}
        actions={
          !recording && (
            <>
              <Link
                className={buttonVariants({ variant: 'outline' })}
                to={`/patients/${patientId}`}
              >
                Back to patient
              </Link>
              {current && start}
            </>
          )
        }
      />
      {recording ? (
        <Recorder
          patientId={patientId}
          onClose={(id) => {
            if (id) setSelected(id)
            setRecording(false)
          }}
        />
      ) : !visits ? (
        <PageLoading />
      ) : !current ? (
        <div className="space-y-3 rounded-xl border border-dashed px-5 py-14 text-center">
          <h2 className="text-lg font-semibold">Record your first set</h2>
          <p className="mx-auto max-w-md text-sm text-muted-foreground">
            Capture one or more squats to review phases, trace hip and knee angles, and compare
            repetitions across visits.
          </p>
          {start}
        </div>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm">
            <label className="min-w-0">
              Visit{' '}
              <select
                className="max-w-full rounded-md border p-2"
                value={current.id}
                onChange={(e) => setSelected(e.target.value)}
              >
                {visits.map((v) => (
                  <option key={v.id} value={v.id}>
                    {visitLabel(v)}
                  </option>
                ))}
              </select>
            </label>
            <Button variant="destructive" onClick={remove}>
              Delete recording
            </Button>
          </div>
          <Review key={current.id} visit={current} visits={visits} />
        </>
      )}
    </>
  )
}
