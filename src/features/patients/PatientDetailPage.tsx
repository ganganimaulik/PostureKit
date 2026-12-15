import { Activity, ChartLine, ClipboardList, Pencil, Plus, Trash2 } from 'lucide-react'
import { lazy, Suspense, useId, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { NotFoundPage } from '@/app/NotFoundPage'
import { ConfirmByTypingDialog } from '@/components/ConfirmByTypingDialog'
import { PageHeader } from '@/components/PageHeader'
import { PageLoading } from '@/components/PageLoading'
import { StatusBadge } from '@/components/StatusBadge'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Spinner } from '@/components/ui/spinner'
import { protocolLabel, formatValue, getView, measurementById } from '@/core'
import { patientsRepo, usePatient, usePatientAssessments, userMessage, type Patient } from '@/data'
import { SIDE_WORD } from '@/features/review/result-text'
import { ageInYears, formatDate, sexLabel } from '@/lib/format'
import { CompareButton } from '@/features/compare/CompareDialog'
import { trendSeries, type TrendSeries } from './trends'

// recharts loads only when a patient has something to chart.
const TrendChart = lazy(() => import('./TrendChart'))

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
            {patient.dob
              ? `${formatDate(patient.dob)} (${ageInYears(patient.dob)} years)`
              : undefined}
          </Detail>
          <Detail label="Height">
            {patient.heightCm !== undefined ? `${patient.heightCm} cm` : undefined}
          </Detail>
          <Detail label="Phone">{patient.phone}</Detail>
          <Detail label="Email">{patient.email}</Detail>
          <Detail label="Notes">
            {patient.notes ? (
              <span className="whitespace-pre-line">{patient.notes}</span>
            ) : undefined}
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
                    {formatDate(assessment.assessedAt)} · {protocolLabel(assessment)}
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

/** "CVA (right) · right side view" */
function seriesLabel(series: TrendSeries): string {
  const def = measurementById(series.measurementId)
  const side = series.side ? ` (${SIDE_WORD[series.side]})` : ''
  return `${def.label}${side} · ${getView(def.source(series.side).view).phrase}`
}

/** docs/SPEC.md §5.4: a measurement across the patient's finalized assessments. */
function Trends({ patientId }: { patientId: string }) {
  const assessments = usePatientAssessments(patientId)
  const series = useMemo(() => trendSeries(assessments ?? []), [assessments])
  const [key, setKey] = useState<string | null>(null)
  const selectId = useId()
  const current = series.find((s) => s.key === key) ?? series[0]

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Trends</h2>
        </CardTitle>
        <CardDescription>Measurements across finalized assessments.</CardDescription>
      </CardHeader>
      <CardContent>
        {assessments === undefined ? (
          <PageLoading />
        ) : !current ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ChartLine aria-hidden />
              </EmptyMedia>
              <EmptyTitle>No trends yet</EmptyTitle>
              <EmptyDescription>Trends appear once an assessment is finalized.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor={selectId} className="text-sm font-medium">
                Measurement
              </label>
              <select
                id={selectId}
                value={current.key}
                onChange={(event) => setKey(event.target.value)}
                className="h-9 max-w-full min-w-0 rounded-md border bg-background px-2 text-sm"
              >
                {series.map((s) => (
                  <option key={s.key} value={s.key}>
                    {seriesLabel(s)}
                  </option>
                ))}
              </select>
            </div>
            <Suspense
              fallback={
                <div className="grid h-60 place-items-center">
                  <Spinner />
                </div>
              }
            >
              <TrendChart series={current} label={seriesLabel(current)} />
            </Suspense>
            {current.points.length === 1 && (
              <p className="text-sm text-muted-foreground">
                Finalize another assessment to see how this changes.
              </p>
            )}
            <table className="w-full text-sm">
              <caption className="sr-only">{seriesLabel(current)} by date</caption>
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="py-1 font-normal">Date</th>
                  <th className="py-1 font-normal">Value</th>
                  <th className="py-1 font-normal">Status</th>
                </tr>
              </thead>
              <tbody>
                {current.points.map((point) => (
                  <tr key={point.assessmentId} className="border-t">
                    <td className="py-1.5">
                      <Link
                        to={`/assessments/${point.assessmentId}/review`}
                        className="hover:underline"
                      >
                        {formatDate(point.date)}
                      </Link>
                    </td>
                    <td className="py-1.5">
                      {formatValue(measurementById(current.measurementId), point.value)}
                    </td>
                    <td className="py-1.5">
                      <StatusBadge status={point.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export function PatientDetailPage() {
  const { patientId } = useParams()
  const navigate = useNavigate()
  const patient = usePatient(patientId)
  const assessments = usePatientAssessments(patientId)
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
              to={`/patients/${patient.id}/movement`}
              className={buttonVariants({ variant: 'outline' })}
            >
              <Activity aria-hidden />
              Dynamic movement
            </Link>
            {assessments && <CompareButton patientId={patient.id} assessments={assessments} />}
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
        <div className="grid min-w-0 content-start gap-4">
          <Assessments patientId={patient.id} />
          <Trends patientId={patient.id} />
        </div>
      </div>
      <ConfirmByTypingDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Delete this patient?"
        description={`This permanently deletes ${patient.fullName} and all of their assessments, recordings, photos and reports. It can't be undone.`}
        confirmText={patient.patientCode}
        confirmLabel="Delete patient"
        onConfirm={remove}
      />
    </>
  )
}
