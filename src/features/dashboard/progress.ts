import { finalizeBlockers, selectedViews, type Focus, type Protocol } from '@/core'
import type { AssessmentView } from '@/data'
import { viewInputs } from '@/features/review/results'

export interface DraftProgress {
  /** Views that are captured and complete. */
  ready: number
  /** Included photos. */
  total: number
  /** Where to carry on. */
  next: 'capture' | 'analyse' | 'review'
}

/** How far a draft has got, from what still blocks finalizing (docs/SPEC.md §5.5). */
export function draftProgress(
  protocol: Protocol,
  views: readonly AssessmentView[],
  focus?: Focus,
): DraftProgress {
  const states = viewInputs(views).filter((v) => !v.excluded)
  const present = new Set(states.map((v) => v.view))
  const total = selectedViews({ protocol, focus }).filter((def) => present.has(def.id)).length
  if (!total) return { ready: 0, total: 0, next: 'capture' }
  const blockers = finalizeBlockers(protocol, states, focus)
  const next = blockers.length ? 'analyse' : 'review'
  return { ready: total - blockers.length, total, next }
}
