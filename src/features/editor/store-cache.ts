// One editor store per stored view, kept while the app is open so undo history survives
// switching view tabs. A store is reused while the view's stored landmarks and calibration are
// ones it loaded or saved; a retake (new photo) or any other change starts a fresh store.

import { onDataReset, type AssessmentView } from '@/data'
import { createEditorStore, type EditorSnapshot, type EditorStore } from './store'

interface Entry {
  store: EditorStore
  imageId: string | undefined
  /** Snapshots this store loaded or saved, as JSON. */
  known: Set<string>
}

const entries = new Map<string, Entry>()

const keyOf = (snapshot: EditorSnapshot): string =>
  JSON.stringify({ landmarks: snapshot.landmarks, calibration: snapshot.calibration })

export function editorStoreFor(view: AssessmentView): EditorStore {
  const key = keyOf(view)
  const entry = entries.get(view.id)
  if (entry && entry.imageId === view.imageId && entry.known.has(key)) return entry.store
  const store = createEditorStore({
    view: view.view,
    size: { width: view.width ?? 0, height: view.height ?? 0 },
    landmarks: view.landmarks,
    calibration: view.calibration,
  })
  entries.set(view.id, { store, imageId: view.imageId, known: new Set([key]) })
  return store
}

/** Call before saving a snapshot, so the stored copy is recognised when it comes back. */
export function markSaving(viewId: string, snapshot: EditorSnapshot): void {
  entries.get(viewId)?.known.add(keyOf(snapshot))
}

onDataReset(forgetEditorStores)

export function forgetEditorStores(): void {
  entries.clear()
}
