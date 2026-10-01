import { useOutletContext } from 'react-router'
import type { Assessment, AssessmentView, Patient } from '@/data'

/** What every wizard step gets from the assessment layout. */
export interface AssessmentContext {
  assessment: Assessment
  patient: Patient | null
  views: AssessmentView[]
}

export const useAssessmentContext = () => useOutletContext<AssessmentContext>()
