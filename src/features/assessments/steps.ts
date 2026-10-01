/** Wizard steps at /assessments/:assessmentId/<step> (docs/SPEC.md §5.5). */
export const STEPS = [
  { id: 'setup', label: 'Setup', available: true },
  { id: 'capture', label: 'Capture', available: true },
  { id: 'analyse', label: 'Analyse', available: true },
  { id: 'review', label: 'Review', available: true },
  // Report arrives in M6.
  { id: 'report', label: 'Report', available: false },
] as const

export type StepId = (typeof STEPS)[number]['id']

export const PROTOCOL_LABELS = { standing: 'Standing', sitting: 'Sitting' } as const
