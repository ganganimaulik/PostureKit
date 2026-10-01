// The landmark editor's state for one view (docs/SPEC.md §9): landmarks and calibration with
// undo/redo (50 steps), the selection, and the live position of a landmark being dragged.
// Pure state logic: the Konva canvas and the autosave hook drive it.

import { createStore, type StoreApi } from 'zustand/vanilla'
import {
  getView,
  type ImageSize,
  type Landmark,
  type Point,
  type ViewCalibration,
  type ViewId,
} from '@/core'

export const HISTORY_LIMIT = 50

/** Arrow-key nudges of one landmark closer together than this are one undo step. */
export const NUDGE_MERGE_MS = 1000

export interface EditorSnapshot {
  landmarks: Landmark[]
  calibration: ViewCalibration
}

export interface EditorState extends EditorSnapshot {
  view: ViewId
  size: ImageSize
  /** Undo stack, oldest first. */
  past: EditorSnapshot[]
  /** Redo stack, next first. */
  future: EditorSnapshot[]
  selectedId: string | null
  /** A landmark being dragged, at its live position; committed by `move` when dropped. */
  live: { id: string; point: Point } | null
  /** Bumped by every change to the landmarks or calibration; autosave watches it. */
  revision: number
  lastNudge: { id: string; at: number } | null
}

export interface EditorActions {
  select(id: string | null): void
  /**
   * Tab / Shift+Tab: the next placed landmark in the view's order. Returns false at either end,
   * clearing the selection, so focus can leave the editor.
   */
  selectNext(step: 1 | -1): boolean
  /** While dragging: the live position, with no history and no change of source. */
  drag(id: string, point: Point): void
  /** Abandons a drag (e.g. a second finger started a pinch): the landmark stays put. */
  cancelDrag(): void
  /** Drops a dragged landmark: it becomes manual and confirmed. */
  move(id: string, point: Point): void
  /** Arrow keys: moves by (dx, dy) image px. Quick repeats on one landmark are one undo step. */
  nudge(id: string, dx: number, dy: number, now?: number): void
  /** Puts a landmark on the photo, placed or not (optional landmarks, guided placement). */
  place(id: string, point: Point): void
  confirm(id: string): void
  /** Confirms the unconfirmed AI landmarks; estimated ones are moved or confirmed one at a time. */
  confirmAllAi(): void
  /** Removes an optional landmark. Required landmarks can't be removed. */
  remove(id: string): void
  setCalibration(patch: Partial<ViewCalibration>): void
  /** Re-run AI: new landmarks in one undoable step. */
  replaceLandmarks(landmarks: readonly Landmark[]): void
  undo(): void
  redo(): void
}

export type EditorStore = StoreApi<EditorState & EditorActions>

export interface EditorInit {
  view: ViewId
  size: ImageSize
  landmarks: readonly Landmark[]
  calibration: ViewCalibration
}

const clamp = (value: number, max: number): number => Math.min(max, Math.max(0, value))

/** Landmarks in the view's head-to-foot order (unknown ids last). */
function inViewOrder(view: ViewId, landmarks: readonly Landmark[]): Landmark[] {
  const order = new Map(getView(view).landmarks.map((def, index) => [def.id, index]))
  const rank = (l: Landmark) => order.get(l.id) ?? Number.MAX_SAFE_INTEGER
  return [...landmarks].sort((a, b) => rank(a) - rank(b))
}

const sameCalibration = (a: ViewCalibration, b: ViewCalibration): boolean =>
  JSON.stringify(a) === JSON.stringify(b)

export function createEditorStore(init: EditorInit): EditorStore {
  return createStore<EditorState & EditorActions>()((set, get) => {
    const snapshot = (): EditorSnapshot => ({
      landmarks: get().landmarks,
      calibration: get().calibration,
    })

    /** Applies a change as a new undo step (or into the last one, when `merge`). */
    const commit = (next: Partial<EditorSnapshot>, extra: Partial<EditorState> = {}) => {
      const state = get()
      set({
        ...next,
        past: [...state.past, snapshot()].slice(-HISTORY_LIMIT),
        future: [],
        revision: state.revision + 1,
        live: null,
        lastNudge: null,
        ...extra,
      })
    }

    const toImage = (point: Point): Point => ({
      x: clamp(point.x, get().size.width),
      y: clamp(point.y, get().size.height),
    })

    const update = (id: string, change: (l: Landmark) => Landmark): Landmark[] | null => {
      const { landmarks } = get()
      const index = landmarks.findIndex((l) => l.id === id)
      const current = landmarks[index]
      if (!current) return null
      const next = [...landmarks]
      next[index] = change(current)
      return next
    }

    const moved =
      (point: Point) =>
      (l: Landmark): Landmark => ({
        ...l,
        ...toImage(point),
        source: 'manual',
        confirmed: true,
      })

    return {
      view: init.view,
      size: init.size,
      landmarks: inViewOrder(init.view, init.landmarks),
      calibration: init.calibration,
      past: [],
      future: [],
      selectedId: null,
      live: null,
      revision: 0,
      lastNudge: null,

      select: (id) => set({ selectedId: id }),

      selectNext: (step) => {
        const { landmarks, selectedId } = get()
        const index = landmarks.findIndex((l) => l.id === selectedId)
        const nextIndex = index === -1 ? (step === 1 ? 0 : landmarks.length - 1) : index + step
        const next = landmarks[nextIndex]
        set({ selectedId: next?.id ?? null })
        return next !== undefined
      },

      drag: (id, point) => set({ live: { id, point: toImage(point) } }),

      cancelDrag: () => set({ live: null }),

      move: (id, point) => {
        const landmarks = update(id, moved(point))
        if (landmarks) commit({ landmarks }, { selectedId: id })
        else set({ live: null })
      },

      nudge: (id, dx, dy, now = Date.now()) => {
        const state = get()
        const landmark = state.landmarks.find((l) => l.id === id)
        if (!landmark) return
        const landmarks = update(id, moved({ x: landmark.x + dx, y: landmark.y + dy }))
        if (!landmarks) return
        const merge =
          state.lastNudge?.id === id &&
          now - state.lastNudge.at < NUDGE_MERGE_MS &&
          state.past.length > 0
        if (merge) {
          set({ landmarks, future: [], revision: state.revision + 1, lastNudge: { id, at: now } })
        } else {
          commit({ landmarks }, { selectedId: id, lastNudge: { id, at: now } })
        }
      },

      place: (id, point) => {
        const state = get()
        if (state.landmarks.some((l) => l.id === id)) return state.move(id, point)
        if (!getView(state.view).landmarks.some((def) => def.id === id)) return
        const landmark: Landmark = {
          id,
          ...toImage(point),
          source: 'manual',
          confirmed: true,
        }
        commit(
          { landmarks: inViewOrder(state.view, [...state.landmarks, landmark]) },
          {
            selectedId: id,
          },
        )
      },

      confirm: (id) => {
        const landmark = get().landmarks.find((l) => l.id === id)
        if (!landmark || landmark.confirmed) return
        const landmarks = update(id, (l) => ({ ...l, confirmed: true }))
        if (landmarks) commit({ landmarks })
      },

      confirmAllAi: () => {
        const { landmarks } = get()
        if (!landmarks.some((l) => l.source === 'ai' && !l.confirmed)) return
        commit({
          landmarks: landmarks.map((l) => (l.source === 'ai' ? { ...l, confirmed: true } : l)),
        })
      },

      remove: (id) => {
        const state = get()
        const def = getView(state.view).landmarks.find((d) => d.id === id)
        if (!def || def.required || !state.landmarks.some((l) => l.id === id)) return
        commit(
          { landmarks: state.landmarks.filter((l) => l.id !== id) },
          { selectedId: state.selectedId === id ? null : state.selectedId },
        )
      },

      setCalibration: (patch) => {
        const calibration = { ...get().calibration, ...patch }
        if (!sameCalibration(calibration, get().calibration)) commit({ calibration })
      },

      replaceLandmarks: (landmarks) => commit({ landmarks: inViewOrder(get().view, landmarks) }),

      undo: () => {
        const state = get()
        const previous = state.past.at(-1)
        if (!previous) return
        set({
          ...previous,
          past: state.past.slice(0, -1),
          future: [snapshot(), ...state.future],
          revision: state.revision + 1,
          live: null,
          lastNudge: null,
        })
      },

      redo: () => {
        const state = get()
        const [next, ...rest] = state.future
        if (!next) return
        set({
          ...next,
          past: [...state.past, snapshot()].slice(-HISTORY_LIMIT),
          future: rest,
          revision: state.revision + 1,
          live: null,
          lastNudge: null,
        })
      },
    }
  })
}

/** The landmarks as shown: a dragged landmark at its live position. */
export function shownLandmarks(state: Pick<EditorState, 'landmarks' | 'live'>): Landmark[] {
  const { live } = state
  if (!live) return state.landmarks
  return state.landmarks.map((l) => (l.id === live.id ? { ...l, ...live.point } : l))
}
