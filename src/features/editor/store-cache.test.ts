import { beforeEach, describe, expect, it } from 'vitest'
import type { AssessmentView } from '@/data'
import { editorStoreFor, forgetEditorStores, markSaving } from './store-cache'

const stored = (patch: Partial<AssessmentView> = {}): AssessmentView => ({
  id: 'view-1',
  assessmentId: 'a-1',
  view: 'anterior',
  imageId: 'image-1',
  width: 1000,
  height: 2000,
  landmarks: [{ id: 'EAR_R', x: 400, y: 300, source: 'ai', confirmed: false }],
  calibration: { rollCorrectionDeg: 0 },
  completed: false,
  ...patch,
})

beforeEach(forgetEditorStores)

describe('editorStoreFor', () => {
  it('keeps the store, and its history, while the stored view is one it loaded or saved', () => {
    const store = editorStoreFor(stored())
    expect(editorStoreFor(stored())).toBe(store)
    store.getState().move('EAR_R', { x: 410, y: 300 })
    const { landmarks, calibration } = store.getState()
    markSaving('view-1', { landmarks, calibration })
    // The saved copy coming back from the database is recognised…
    expect(editorStoreFor(stored({ landmarks, calibration }))).toBe(store)
    // …and so is the old copy, if the save hasn't landed yet.
    expect(editorStoreFor(stored())).toBe(store)
    expect(store.getState().past).toHaveLength(1)
  })

  it('starts afresh after a retake or a change made elsewhere', () => {
    const store = editorStoreFor(stored())
    expect(editorStoreFor(stored({ imageId: 'image-2' }))).not.toBe(store)
    const other = editorStoreFor(stored({ imageId: 'image-2' }))
    const changed = stored({
      imageId: 'image-2',
      landmarks: [{ id: 'EAR_R', x: 1, y: 1, source: 'manual', confirmed: true }],
    })
    expect(editorStoreFor(changed)).not.toBe(other)
  })
})
