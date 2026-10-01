import { Link } from 'react-router'
import { buttonVariants } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@/components/ui/empty'
import { useAssessmentContext } from './context'

/** Review (M5) and Report (M6) aren't built yet. */
export function StepPlaceholder({ step }: { step: string }) {
  const { assessment } = useAssessmentContext()
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyTitle>{step} isn&apos;t available yet</EmptyTitle>
        <EmptyDescription>This step arrives in a later update.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link
          to={`/assessments/${assessment.id}/analyse`}
          className={buttonVariants({ variant: 'outline' })}
        >
          Back to analyse
        </Link>
      </EmptyContent>
    </Empty>
  )
}

export const ReviewPlaceholder = () => <StepPlaceholder step="Review" />
export const ReportPlaceholder = () => <StepPlaceholder step="Report" />
