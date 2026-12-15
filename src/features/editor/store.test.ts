import { describe, expect, it } from 'vitest'
import type { Landmark } from '@/core'
import { createEditorStore, HISTORY_LIMIT, NUDGE_MERGE_MS, shownLandmarks } from './store'

const lm = (id: string, x: number, y: number, extra: Partial<Landmark> = {}): Landmark => ({
  id,
  x,
  y,
  source: 'ai',
  confirmed: false,
  confidence: 0.9,
  ...extra,
})

/** A side view: TRAGUS and HH from AI, C7 estimated, ASIS_S (optional) placed by hand. */
function sideView() {
  return createEditorStore({
    view: 'lateral_right',
    size: { width: 1000, height: 2000 },
    landmarks: [
      lm('HH', 500, 600),
      lm('TRAGUS', 540, 300),
      lm('C7', 470, 420, { source: 'estimated', confidence: undefined }),
      lm('ASIS_S', 560, 1000, { source: 'manual', confirmed: true }),
    ],
    calibration: { rollCorrectionDeg: 0, anteriorSign: 1 },
  })
}

const byId = (store: ReturnType<typeof sideView>, id: string) =>
  store.getState().landmarks.find((l) => l.id === id)

describe('editor store: confirm rules', () => {
  it('moving a landmark makes it manual and confirmed', () => {
    const store = sideView()
    store.getState().move('C7', { x: 460, y: 430 })
    expect(byId(store, 'C7')).toMatchObject({ x: 460, y: 430, source: 'manual', confirmed: true })
    expect(store.getState().selectedId).toBe('C7')
  })

  it('an estimated landmark can be confirmed where it is', () => {
    const store = sideView()
    store.getState().confirm('C7')
    expect(byId(store, 'C7')).toMatchObject({
      x: 470,
      y: 420,
      source: 'estimated',
      confirmed: true,
    })
  })

  it('confirms all placed landmarks in one undo step', () => {
    const store = sideView()
    store.getState().confirmAll()
    expect(byId(store, 'TRAGUS')?.confirmed).toBe(true)
    expect(byId(store, 'HH')?.confirmed).toBe(true)
    expect(byId(store, 'C7')).toMatchObject({ source: 'estimated', confirmed: true })
    // Nothing left to confirm: no new undo step.
    store.getState().confirmAll()
    store.getState().undo()
    expect(byId(store, 'C7')?.confirmed).toBe(false)
    expect(byId(store, 'HH')?.confirmed).toBe(false)
    expect(byId(store, 'ASIS_S')?.confirmed).toBe(true)
  })

  it('removes optional landmarks only', () => {
    const store = sideView()
    store.getState().select('ASIS_S')
    store.getState().remove('ASIS_S')
    expect(byId(store, 'ASIS_S')).toBeUndefined()
    expect(store.getState().selectedId).toBeNull()
    store.getState().remove('TRAGUS')
    expect(byId(store, 'TRAGUS')).toBeDefined()
  })

  it('places a missing landmark as manual and confirmed, in the view’s order', () => {
    const store = sideView()
    store.getState().place('PSIS_S', { x: 420, y: 980 })
    expect(store.getState().landmarks.map((l) => l.id)).toEqual([
      'TRAGUS',
      'C7',
      'HH',
      'ASIS_S',
      'PSIS_S',
    ])
    expect(byId(store, 'PSIS_S')).toMatchObject({ source: 'manual', confirmed: true })
    // An unknown id is ignored; placing an existing landmark moves it.
    store.getState().place('NOPE', { x: 1, y: 1 })
    expect(byId(store, 'NOPE')).toBeUndefined()
    store.getState().place('HH', { x: 510, y: 610 })
    expect(byId(store, 'HH')).toMatchObject({ x: 510, y: 610, source: 'manual' })
  })

  it('keeps landmarks on the photo', () => {
    const store = sideView()
    store.getState().move('HH', { x: -40, y: 2400 })
    expect(byId(store, 'HH')).toMatchObject({ x: 0, y: 2000 })
    store.getState().drag('HH', { x: 1200, y: -5 })
    expect(store.getState().live?.point).toEqual({ x: 1000, y: 0 })
  })
})

describe('editor store: dragging', () => {
  it('shows the live position while dragging and commits one step on drop', () => {
    const store = sideView()
    store.getState().drag('HH', { x: 505, y: 605 })
    store.getState().drag('HH', { x: 520, y: 620 })
    expect(store.getState().past).toHaveLength(0)
    expect(byId(store, 'HH')).toMatchObject({ x: 500, y: 600, source: 'ai' })
    expect(shownLandmarks(store.getState()).find((l) => l.id === 'HH')).toMatchObject({
      x: 520,
      y: 620,
    })
    store.getState().move('HH', { x: 520, y: 620 })
    expect(store.getState().live).toBeNull()
    expect(store.getState().past).toHaveLength(1)
    expect(shownLandmarks(store.getState())).toBe(store.getState().landmarks)
  })

  it('a cancelled drag leaves the landmark where it was', () => {
    const store = sideView()
    store.getState().drag('HH', { x: 505, y: 605 })
    store.getState().cancelDrag()
    expect(store.getState().live).toBeNull()
    expect(store.getState().past).toHaveLength(0)
    expect(byId(store, 'HH')).toMatchObject({ x: 500, y: 600 })
  })
})

describe('editor store: undo and redo', () => {
  it('undoes and redoes moves, confirmations and calibration', () => {
    const store = sideView()
    const original = store.getState().landmarks
    store.getState().move('HH', { x: 520, y: 620 })
    store.getState().confirm('C7')
    store.getState().setCalibration({ anteriorSign: -1 })

    store.getState().undo()
    expect(store.getState().calibration.anteriorSign).toBe(1)
    store.getState().undo()
    expect(byId(store, 'C7')?.confirmed).toBe(false)
    store.getState().undo()
    expect(store.getState().landmarks).toEqual(original)
    store.getState().undo() // nothing left
    expect(store.getState().landmarks).toEqual(original)

    store.getState().redo()
    expect(byId(store, 'HH')).toMatchObject({ x: 520, source: 'manual', confirmed: true })
    store.getState().redo()
    store.getState().redo()
    expect(store.getState().calibration.anteriorSign).toBe(-1)
    store.getState().redo() // nothing left
    expect(store.getState().future).toHaveLength(0)
  })

  it('a new change after undo clears the redo stack', () => {
    const store = sideView()
    store.getState().move('HH', { x: 520, y: 620 })
    store.getState().undo()
    store.getState().move('TRAGUS', { x: 550, y: 310 })
    expect(store.getState().future).toHaveLength(0)
    store.getState().redo()
    expect(byId(store, 'HH')?.source).toBe('ai')
  })

  it(`keeps the last ${HISTORY_LIMIT} steps`, () => {
    const store = sideView()
    for (let i = 1; i <= 60; i++) store.getState().move('HH', { x: 500 + i, y: 600 })
    for (let i = 0; i < 70; i++) store.getState().undo()
    expect(byId(store, 'HH')?.x).toBe(510)
    expect(store.getState().future).toHaveLength(HISTORY_LIMIT)
  })

  it('merges quick nudges of one landmark into one step', () => {
    const store = sideView()
    store.getState().nudge('HH', 1, 0, 1000)
    store.getState().nudge('HH', 1, 0, 1500)
    store.getState().nudge('HH', 0, 10, 2000)
    expect(byId(store, 'HH')).toMatchObject({ x: 502, y: 610, source: 'manual', confirmed: true })
    expect(store.getState().past).toHaveLength(1)
    // After a pause, or on another landmark, nudges start a new step.
    store.getState().nudge('HH', 1, 0, 2000 + NUDGE_MERGE_MS)
    store.getState().nudge('TRAGUS', -1, 0, 3100)
    expect(store.getState().past).toHaveLength(3)
    store.getState().undo()
    store.getState().undo()
    store.getState().undo()
    expect(byId(store, 'HH')).toMatchObject({ x: 500, y: 600, source: 'ai' })
  })

  it('ignores calibration changes that change nothing', () => {
    const store = sideView()
    store.getState().setCalibration({ anteriorSign: 1 })
    expect(store.getState().past).toHaveLength(0)
    expect(store.getState().revision).toBe(0)
  })

  it('re-run AI is one undoable step', () => {
    const store = sideView()
    store.getState().replaceLandmarks([lm('HH', 400, 400)])
    expect(store.getState().landmarks.map((l) => l.id)).toEqual(['HH'])
    store.getState().undo()
    expect(store.getState().landmarks).toHaveLength(4)
  })

  it('counts revisions for autosave', () => {
    const store = sideView()
    store.getState().move('HH', { x: 520, y: 620 })
    store.getState().undo()
    store.getState().redo()
    store.getState().select('TRAGUS')
    store.getState().drag('HH', { x: 1, y: 1 })
    expect(store.getState().revision).toBe(3)
  })
})

describe('editor store: selection', () => {
  it('Tab cycles placed landmarks in the view’s order, then lets focus leave', () => {
    const store = sideView()
    const next = () => store.getState().selectNext(1)
    expect(next()).toBe(true)
    expect(store.getState().selectedId).toBe('TRAGUS')
    next()
    next()
    next()
    expect(store.getState().selectedId).toBe('ASIS_S')
    expect(next()).toBe(false)
    expect(store.getState().selectedId).toBeNull()
    expect(store.getState().selectNext(-1)).toBe(true)
    expect(store.getState().selectedId).toBe('ASIS_S')
  })
})
