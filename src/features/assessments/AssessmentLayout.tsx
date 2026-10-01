import { RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { Outlet, useParams } from 'react-router'
import { toast } from 'sonner'
import { NotFoundPage } from '@/app/NotFoundPage'
import { PageHeader } from '@/components/PageHeader'
import { PageLoading } from '@/components/PageLoading'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  assessmentsRepo,
  useAssessment,
  useAssessmentViews,
  usePatient,
  userMessage,
  type Assessment,
} from '@/data'
import { formatDate } from '@/lib/format'
import type { AssessmentContext } from './context'
import { PROTOCOL_LABELS } from './steps'
import { StepNav } from './StepNav'

/** Finalized assessments are read-only; reopening (after a confirmation) makes them a draft again. */
function ReopenButton({ assessment }: { assessment: Assessment }) {
  const [open, setOpen] = useState(false)
  const reopen = async () => {
    setOpen(false)
    try {
      await assessmentsRepo.reopen(assessment.id)
      toast.success('Reopened as a draft.')
    } catch (error) {
      toast.error(userMessage(error))
    }
  }
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <RotateCcw aria-hidden />
        Reopen
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reopen this assessment?</AlertDialogTitle>
            <AlertDialogDescription>
              It goes back to draft so you can change it. Its stored results and reports are cleared
              until you finalize it again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button onClick={() => void reopen()}>Reopen</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

/** /assessments/:assessmentId/*: loads the assessment once for every step. */
export function AssessmentLayout() {
  const { assessmentId } = useParams()
  const assessment = useAssessment(assessmentId)
  const patient = usePatient(assessment?.patientId)
  const views = useAssessmentViews(assessmentId)

  if (assessment === undefined || views === undefined || (assessment && patient === undefined)) {
    return <PageLoading />
  }
  if (!assessment) return <NotFoundPage />

  const context: AssessmentContext = { assessment, patient: patient ?? null, views }
  const who = patient ? `${patient.fullName} · ${patient.patientCode}` : 'Unknown patient'
  return (
    <>
      <PageHeader
        title={`${PROTOCOL_LABELS[assessment.protocol]} assessment`}
        description={`${who} · ${formatDate(assessment.assessedAt)}`}
        actions={
          <>
            <Badge variant={assessment.status === 'finalized' ? 'default' : 'secondary'}>
              {assessment.status === 'finalized' ? 'Finalized' : 'Draft'}
            </Badge>
            {assessment.status === 'finalized' && <ReopenButton assessment={assessment} />}
          </>
        }
      />
      <StepNav assessmentId={assessment.id} />
      <Outlet context={context} />
    </>
  )
}
