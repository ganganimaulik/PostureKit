import { finalizeBlockers, selectedViews, type Focus, type Protocol } from '@/core'
import type { AssessmentView } from '@/data'

export interface DraftProgress {
  /** Views that are captured and complete, or excluded. */
  ready: number
  /** Required views plus any optional ones that have a photo. */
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
  const states = views.map((v) => ({
    view: v.view,
    landmarks: v.landmarks,
    excluded: !!v.excludedReason,
  }))
  const blockers = finalizeBlockers(protocol, states, focus)
  const present = new Set(views.map((v) => v.view))
  const total = selectedViews({ protocol, focus }).filter(
    (def) => !def.optional || present.has(def.id),
  ).length
  const next = blockers.some((b) => b.reason === 'not-captured')
    ? 'capture'
    : blockers.length > 0
      ? 'analyse'
      : 'review'
  return { ready: total - blockers.length, total, next }
}
