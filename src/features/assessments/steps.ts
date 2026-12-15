/** Wizard steps at /assessments/:assessmentId/<step> (docs/SPEC.md §5.5). */
export const STEPS = [
  { id: 'setup', label: 'Setup', available: true },
  { id: 'capture', label: 'Capture', available: true },
  { id: 'analyse', label: 'Analyse', available: true },
  { id: 'review', label: 'Review', available: true },
  { id: 'report', label: 'Report', available: true },
] as const

export type StepId = (typeof STEPS)[number]['id']

export const PROTOCOL_LABELS = {
  combined: 'Combined',
  standing: 'Standing',
  sitting: 'Sitting',
  squat: 'Squat',
} as const
