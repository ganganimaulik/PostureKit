import { Link, useParams } from 'react-router'
import { NotFoundPage } from '@/app/NotFoundPage'
import { PageHeader } from '@/components/PageHeader'
import { cn } from '@/lib/utils'

/** Wizard steps at /assessments/:assessmentId/<step> (docs/SPEC.md §5.5). */
const STEPS = [
  { id: 'setup', label: 'Setup' },
  { id: 'capture', label: 'Capture' },
  { id: 'analyse', label: 'Analyse' },
  { id: 'review', label: 'Review' },
  { id: 'report', label: 'Report' },
] as const

/** Lazy-loaded route: the capture, editor and report chunks will hang off this page. */
export function AssessmentWizardPage() {
  const { assessmentId = '', step } = useParams()
  const current = STEPS.findIndex((s) => s.id === step)
  if (current === -1) return <NotFoundPage />

  return (
    <>
      <PageHeader title="Assessment" description={`Step ${current + 1} of ${STEPS.length}`} />
      <nav aria-label="Assessment steps">
        <ol className="flex flex-wrap gap-2">
          {STEPS.map((s, index) => (
            <li key={s.id}>
              <Link
                to={`/assessments/${encodeURIComponent(assessmentId)}/${s.id}`}
                aria-current={index === current ? 'step' : undefined}
                className={cn(
                  'inline-flex h-8 items-center gap-2 rounded-md border px-3 text-sm',
                  index === current
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'bg-background',
                )}
              >
                <span aria-hidden className="tabular-nums">
                  {index + 1}
                </span>
                {s.label}
              </Link>
            </li>
          ))}
        </ol>
      </nav>
    </>
  )
}
