import { NavLink } from 'react-router'
import { cn } from '@/lib/utils'
import { STEPS } from './steps'

export function StepNav({ assessmentId }: { assessmentId: string }) {
  return (
    <nav aria-label="Assessment steps" className="mb-6 overflow-x-auto">
      <ol className="flex min-w-max gap-2">
        {STEPS.map((step, index) => {
          const content = (
            <>
              <span aria-hidden className="tabular-nums">
                {index + 1}
              </span>
              {step.label}
            </>
          )
          const base = 'inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm'
          return (
            <li key={step.id}>
              {step.available ? (
                <NavLink
                  to={`/assessments/${assessmentId}/${step.id}`}
                  className={({ isActive }) =>
                    cn(
                      base,
                      isActive
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'bg-background hover:bg-muted',
                    )
                  }
                  // NavLink sets aria-current="page"; the step list reads it as the current step.
                >
                  {content}
                </NavLink>
              ) : (
                <span
                  aria-disabled="true"
                  title="Not available yet"
                  className={cn(base, 'cursor-not-allowed bg-muted/40 text-muted-foreground')}
                >
                  {content}
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
