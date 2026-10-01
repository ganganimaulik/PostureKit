import { ClipboardList, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { NotFoundPage } from '@/app/NotFoundPage'
import { ConfirmByTypingDialog } from '@/components/ConfirmByTypingDialog'
import { PageHeader } from '@/components/PageHeader'
import { PageLoading } from '@/components/PageLoading'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { patientsRepo, usePatient, usePatientAssessments, userMessage, type Patient } from '@/data'
import { ageInYears, formatDate, sexLabel } from '@/lib/format'

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children ?? '—'}</dd>
    </div>
  )
}

function Profile({ patient }: { patient: Patient }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Profile</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <dl>
          <Detail label="Code">
            <span className="font-mono">{patient.patientCode}</span>
          </Detail>
          <Detail label="Sex">{sexLabel(patient.sex)}</Detail>
          <Detail label="Date of birth">
            {patient.dob && `${formatDate(patient.dob)} (${ageInYears(patient.dob)} years)`}
          </Detail>
          <Detail label="Height">
            {patient.heightCm !== undefined && `${patient.heightCm} cm`}
          </Detail>
          <Detail label="Phone">{patient.phone}</Detail>
          <Detail label="Email">{patient.email}</Detail>
          <Detail label="Notes">
            {patient.notes && <span className="whitespace-pre-line">{patient.notes}</span>}
          </Detail>
        </dl>
      </CardContent>
    </Card>
  )
}

function Assessments({ patientId }: { patientId: string }) {
  const assessments = usePatientAssessments(patientId)
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Assessments</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {assessments === undefined ? (
          <PageLoading />
        ) : assessments.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ClipboardList aria-hidden />
              </EmptyMedia>
              <EmptyTitle>No assessments yet</EmptyTitle>
              <EmptyDescription>This patient&apos;s assessments will appear here.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="divide-y">
            {assessments.map((assessment) => (
              <li key={assessment.id}>
                <Link
                  to={`/assessments/${assessment.id}`}
                  className="flex items-center justify-between gap-2 py-2 text-sm hover:underline"
                >
                  <span>
                    {formatDate(assessment.assessedAt)} ·{' '}
                    {assessment.protocol === 'standing' ? 'Standing' : 'Sitting'}
                  </span>
                  <Badge variant={assessment.status === 'finalized' ? 'default' : 'secondary'}>
                    {assessment.status === 'finalized' ? 'Finalized' : 'Draft'}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

export function PatientDetailPage() {
  const { patientId } = useParams()
  const navigate = useNavigate()
  const patient = usePatient(patientId)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  if (patient === undefined || (deleting && patient === null)) return <PageLoading />
  if (patient === null) return <NotFoundPage />

  const remove = async () => {
    setDeleting(true)
    try {
      await patientsRepo.remove(patient.id)
      toast.success(`Deleted ${patient.fullName}.`)
      navigate('/patients', { replace: true })
    } catch (error) {
      setDeleting(false)
      toast.error(userMessage(error))
    }
  }

  return (
    <>
      <PageHeader
        title={patient.fullName}
        description={patient.patientCode}
        actions={
          <>
            <Link to={`/assessments/new?patientId=${patient.id}`} className={buttonVariants()}>
              <Plus aria-hidden />
              New assessment
            </Link>
            <Link
              to={`/patients/${patient.id}/edit`}
              className={buttonVariants({ variant: 'outline' })}
            >
              <Pencil aria-hidden />
              Edit
            </Link>
            <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
              <Trash2 aria-hidden />
              Delete
            </Button>
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Profile patient={patient} />
        <Assessments patientId={patient.id} />
      </div>
      <ConfirmByTypingDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Delete this patient?"
        description={`This permanently deletes ${patient.fullName} and all of their assessments, photos and reports. It can't be undone.`}
        confirmText={patient.patientCode}
        confirmLabel="Delete patient"
        onConfirm={remove}
      />
    </>
  )
}
