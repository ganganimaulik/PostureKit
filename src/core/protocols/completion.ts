// Review state of views (docs/SPEC.md §5.5, §9): a view is complete when every required landmark
// is placed; finalizing needs every included view complete.

import type { Landmark, Protocol, ViewId } from '../types'
import { selectedViews, type Focus } from './focus'
import { getView, type LandmarkDefinition, type ViewDefinition } from './views'

export interface ViewReview {
  complete: boolean
  /** Required landmarks that are missing, in the view's order. */
  toReview: string[]
}

export function reviewView(
  view: ViewId,
  landmarks: readonly Landmark[],
  definition: ViewDefinition = getView(view),
): ViewReview {
  const placed = new Set(landmarks.map((l) => l.id))
  const toReview = definition.landmarks
    .filter((def) => def.required && !placed.has(def.id))
    .map((def) => def.id)
  return { complete: toReview.length === 0, toReview }
}

export interface ViewState {
  view: ViewId
  landmarks: readonly Landmark[]
  /** Set when the clinician excluded the view (e.g. the patient can't stand unaided). */
  excluded?: boolean
}

export type FinalizeBlocker =
  { reason: 'no-photos' } | { view: ViewId; reason: 'missing-landmarks'; landmarks: string[] }

/** Require at least one included photo and complete landmarks on each included photo. */
export function finalizeBlockers(
  protocol: Protocol,
  views: readonly ViewState[],
  focus?: Focus,
): FinalizeBlocker[] {
  const byView = new Map(views.map((v) => [v.view, v]))
  const blockers: FinalizeBlocker[] = []
  let captured = false
  for (const definition of selectedViews({ protocol, focus })) {
    const { id } = definition
    const state = byView.get(id)
    if (!state || state.excluded) continue
    captured = true
    const { complete, toReview } = reviewView(id, state.landmarks, definition)
    if (!complete) blockers.push({ view: id, reason: 'missing-landmarks', landmarks: toReview })
  }
  return captured ? blockers : [{ reason: 'no-photos' }]
}

/**
 * Guided placement (docs/SPEC.md §9): the required landmarks that are estimated or missing, in the view's head-to-foot order.
 */
export function guidedSteps(
  view: ViewId,
  landmarks: readonly Landmark[],
  definition: ViewDefinition = getView(view),
): LandmarkDefinition[] {
  const byId = new Map(landmarks.map((l) => [l.id, l]))
  return definition.landmarks.filter((def) => {
    if (!def.required) return false
    const landmark = byId.get(def.id)
    return !landmark || landmark.source === 'estimated'
  })
}
