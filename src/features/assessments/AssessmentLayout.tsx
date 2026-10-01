import { Outlet, useParams } from 'react-router'
import { NotFoundPage } from '@/app/NotFoundPage'
import { PageHeader } from '@/components/PageHeader'
import { PageLoading } from '@/components/PageLoading'
import { Badge } from '@/components/ui/badge'
import { useAssessment, useAssessmentViews, usePatient } from '@/data'
import { formatDate } from '@/lib/format'
import type { AssessmentContext } from './context'
import { PROTOCOL_LABELS } from './steps'
import { StepNav } from './StepNav'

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
          <Badge variant={assessment.status === 'finalized' ? 'default' : 'secondary'}>
            {assessment.status === 'finalized' ? 'Finalized' : 'Draft'}
          </Badge>
        }
      />
      <StepNav assessmentId={assessment.id} />
      <Outlet context={context} />
    </>
  )
}
