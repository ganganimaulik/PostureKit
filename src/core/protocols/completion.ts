// Review state of views (docs/SPEC.md §5.5, §9): a view is complete when every required landmark
// is confirmed; finalizing needs every included view complete.

import type { Landmark, Protocol, ViewId } from '../types'
import { getView, PROTOCOLS, type LandmarkDefinition } from './views'

export interface ViewReview {
  complete: boolean
  /** Required landmarks that are unconfirmed or not placed, in the view's order. */
  toReview: string[]
}

export function reviewView(view: ViewId, landmarks: readonly Landmark[]): ViewReview {
  const byId = new Map(landmarks.map((l) => [l.id, l]))
  const toReview = getView(view)
    .landmarks.filter((def) => def.required && byId.get(def.id)?.confirmed !== true)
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
  | { view: ViewId; reason: 'not-captured' }
  | { view: ViewId; reason: 'unconfirmed'; landmarks: string[] }

/**
 * What stops an assessment being finalized. Every required view must be captured or excluded
 * (the heel close-up is optional), and every included view must be complete.
 */
export function finalizeBlockers(
  protocol: Protocol,
  views: readonly ViewState[],
): FinalizeBlocker[] {
  const byView = new Map(views.map((v) => [v.view, v]))
  const blockers: FinalizeBlocker[] = []
  for (const id of PROTOCOLS[protocol].views) {
    const state = byView.get(id)
    if (!state) {
      if (!getView(id).optional) blockers.push({ view: id, reason: 'not-captured' })
      continue
    }
    if (state.excluded) continue
    const { complete, toReview } = reviewView(id, state.landmarks)
    if (!complete) blockers.push({ view: id, reason: 'unconfirmed', landmarks: toReview })
  }
  return blockers
}

/**
 * Guided placement (docs/SPEC.md §9): the required landmarks that are estimated and not yet
 * confirmed, or not placed, in the view's head-to-foot order.
 */
export function guidedSteps(view: ViewId, landmarks: readonly Landmark[]): LandmarkDefinition[] {
  const byId = new Map(landmarks.map((l) => [l.id, l]))
  return getView(view).landmarks.filter((def) => {
    if (!def.required) return false
    const landmark = byId.get(def.id)
    return !landmark || (landmark.source === 'estimated' && !landmark.confirmed)
  })
}
