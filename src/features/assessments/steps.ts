/** Wizard steps at /assessments/:assessmentId/<step> (docs/SPEC.md §5.5). */
export const STEPS = [
  { id: 'setup', label: 'Setup', available: true },
  { id: 'capture', label: 'Capture', available: true },
  { id: 'analyse', label: 'Analyse', available: true },
  // Review (M5) and Report (M6) arrive in later milestones.
  { id: 'review', label: 'Review', available: false },
  { id: 'report', label: 'Report', available: false },
] as const

export type StepId = (typeof STEPS)[number]['id']

export const PROTOCOL_LABELS = { standing: 'Standing', sitting: 'Sitting' } as const
